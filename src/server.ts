import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express, {NextFunction, Request, Response} from 'express';
import {createHash, randomBytes, scryptSync, timingSafeEqual} from 'node:crypto';
import {join} from 'node:path';
import {INITIAL_PRODUCTS} from './app/data/products';
import type {
  AdminOrderRecord,
  AdminOverview,
  NewsletterSubscriber,
  OrderStatus,
  Product,
} from './app/models';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
app.set('trust proxy', 1);
app.use(express.json({limit: '1mb'}));

const allowedHosts = ['localhost', '127.0.0.1', '*.run.app'];
if (process.env['APP_URL']) {
  try {
    const appHost = new URL(process.env['APP_URL']).hostname;
    if (appHost && !allowedHosts.includes(appHost)) {
      allowedHosts.push(appHost);
    }
  } catch {
    // ignore malformed APP_URL
  }
}

const angularApp = new AngularNodeAppEngine({allowedHosts});

// -----------------------------------------------------------------------------
// Server-side Security & Auth State
// -----------------------------------------------------------------------------

interface StoredAdminCredential {
  email: string;
  salt: string;
  hash: string;
}

interface AdminSession {
  token: string;
  email: string;
  authSource: 'env' | 'setup';
  createdAt: number;
  expiresAt: number;
}

interface LoginRateEntry {
  count: number;
  resetAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_MAX_ATTEMPTS = 10;
const FREE_SHIPPING_THRESHOLD = 120;
const STANDARD_SHIPPING_FEE = 9.99;

const ALLOWED_CATEGORIES: Product['category'][] = [
  'Men',
  'Women',
  'Kids',
  'Running',
  'Lifestyle',
  'New Arrivals',
];

const ALLOWED_ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

// Claimed admin fallback (only used when ADMIN_PASSWORD env var is not configured)
let claimedAdmin: StoredAdminCredential | null = null;
const activeSessions = new Map<string, AdminSession>();
const loginAttempts = new Map<string, LoginRateEntry>();

// Ephemeral server-side stores seeded from the official catalog
let productsStore: Product[] = structuredClone(INITIAL_PRODUCTS);
const ordersStore: AdminOrderRecord[] = [];
const subscribersStore = new Map<string, NewsletterSubscriber>();

function getEnvAdminConfig(): {email: string; password: string} | null {
  const password = process.env['ADMIN_PASSWORD'] ?? '';
  if (!password.trim()) {
    return null;
  }
  const email = (process.env['ADMIN_EMAIL'] ?? '').trim().toLowerCase();
  return {email, password};
}

function hashPasswordWithSalt(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString('hex');
}

function safeEqualsString(a: string, b: string): boolean {
  const bufA = createHash('sha256').update(a, 'utf8').digest();
  const bufB = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(bufA, bufB);
}

function verifyPasswordHash(password: string, cred: StoredAdminCredential): boolean {
  const candidateHex = hashPasswordWithSalt(password, cred.salt);
  const candidateBuf = Buffer.from(candidateHex, 'hex');
  const expectedBuf = Buffer.from(cred.hash, 'hex');
  if (candidateBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(candidateBuf, expectedBuf);
}

function createSession(email: string, authSource: 'env' | 'setup'): AdminSession {
  pruneExpiredSessions();
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  const session: AdminSession = {
    token,
    email,
    authSource,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  activeSessions.set(token, session);
  return session;
}

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [token, session] of activeSessions.entries()) {
    if (session.expiresAt <= now) {
      activeSessions.delete(token);
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string') {
    return null;
  }
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return null;
  }
  const token = parts[1].trim();
  return token.length > 0 ? token : null;
}

function getAuthenticatedSession(req: Request): AdminSession | null {
  const token = extractBearerToken(req);
  if (!token) {
    return null;
  }
  const session = activeSessions.get(token);
  if (!session) {
    return null;
  }
  if (session.expiresAt <= Date.now()) {
    activeSessions.delete(token);
    return null;
  }
  return session;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.status(401).json({error: 'Unauthorized. Please sign in to the admin panel.'});
    return;
  }
  res.locals['adminSession'] = session;
  next();
}

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(ip, {count: 0, resetAt: now + LOGIN_WINDOW_MS});
    return true;
  }
  return entry.count < LOGIN_MAX_ATTEMPTS;
}

function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(ip, {count: 1, resetAt: now + LOGIN_WINDOW_MS});
  } else {
    entry.count += 1;
  }
}

function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) {
    return false;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, maxLen);
}

function slugifyId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const candidate = base || 'sneaker';
  if (!productsStore.some((p) => p.id === candidate)) {
    return candidate;
  }
  return `${candidate}-${randomBytes(2).toString('hex')}`;
}

function parseProductInput(
  body: Record<string, unknown>,
  existingId?: string,
): {product?: Product; error?: string} {
  const name = sanitizeText(body['name'], 100);
  if (!name) {
    return {error: 'Product name is required.'};
  }

  const priceNum = Number(body['price']);
  if (!Number.isFinite(priceNum) || priceNum <= 0 || priceNum > 100000) {
    return {error: 'Price must be a valid positive number.'};
  }

  let originalPrice: number | undefined;
  if (body['originalPrice'] !== undefined && body['originalPrice'] !== null && body['originalPrice'] !== '') {
    const origNum = Number(body['originalPrice']);
    if (!Number.isFinite(origNum) || origNum <= 0 || origNum > 100000) {
      return {error: 'Original price must be a valid positive number.'};
    }
    originalPrice = Math.round(origNum * 100) / 100;
  }

  const category = sanitizeText(body['category'], 32) as Product['category'];
  if (!ALLOWED_CATEGORIES.includes(category)) {
    return {error: 'Please select a valid category.'};
  }

  const defaultBadgeMap: Record<Product['category'], string> = {
    Men: "Men's Sneakers",
    Women: "Women's Sneakers",
    Kids: 'Kids Sneakers',
    Running: 'Running Shoes',
    Lifestyle: 'Lifestyle Sneakers',
    'New Arrivals': 'New Arrivals',
  };

  const categoryBadge = sanitizeText(body['categoryBadge'], 50) || defaultBadgeMap[category];
  const shortDescription = sanitizeText(body['shortDescription'], 240);
  const description = sanitizeText(body['description'], 1500) || shortDescription;
  if (!shortDescription) {
    return {error: 'Short description is required.'};
  }

  const rawImage = sanitizeText(body['image'], 500);
  if (!isSafeImageUrl(rawImage)) {
    return {error: 'Please provide a valid http(s) or local /images/ product image URL.'};
  }

  let gallery: string[] = [rawImage];
  if (Array.isArray(body['gallery'])) {
    const safeGallery = body['gallery']
      .filter((u): u is string => typeof u === 'string' && isSafeImageUrl(u))
      .map((u) => u.trim())
      .slice(0, 6);
    if (safeGallery.length > 0) {
      gallery = safeGallery;
    }
  }

  const colorsRaw = Array.isArray(body['colors']) ? body['colors'] : [];
  const colors = colorsRaw
    .map((c) => {
      if (!c || typeof c !== 'object') {
        return null;
      }
      const rec = c as Record<string, unknown>;
      const colorName = sanitizeText(rec['name'], 40);
      const colorHex = sanitizeText(rec['hex'], 16);
      if (!colorName || !/^#[0-9a-fA-F]{3,8}$/.test(colorHex)) {
        return null;
      }
      return {name: colorName, hex: colorHex};
    })
    .filter((c): c is {name: string; hex: string} => c !== null)
    .slice(0, 8);

  const safeColors =
    colors.length > 0 ? colors : [{name: 'Mocha Espresso', hex: '#4B3928'}];

  const sizesRaw = Array.isArray(body['sizes']) ? body['sizes'] : [];
  const sizes = [...new Set(
    sizesRaw
      .map((s) => Number(s))
      .filter((s) => Number.isFinite(s) && s >= 1 && s <= 20),
  )].sort((a, b) => a - b);

  const safeSizes = sizes.length > 0 ? sizes : [6, 7, 8, 9, 10, 11, 12];

  const ratingRaw = body['rating'] !== undefined ? Number(body['rating']) : 4.8;
  const rating = Number.isFinite(ratingRaw)
    ? Math.max(0, Math.min(5, Math.round(ratingRaw * 10) / 10))
    : 4.8;

  const reviewRaw = body['reviewCount'] !== undefined ? Number(body['reviewCount']) : 1;
  const reviewCount = Number.isFinite(reviewRaw) && reviewRaw >= 0 ? Math.floor(reviewRaw) : 1;

  const materials =
    sanitizeText(body['materials'], 240) || 'Full-grain leather and breathable recycled mesh';
  const cushioning =
    sanitizeText(body['cushioning'], 240) || 'CloudForm™ dual-density EVA midsole';

  const product: Product = {
    id: existingId ?? slugifyId(name),
    name,
    price: Math.round(priceNum * 100) / 100,
    ...(originalPrice ? {originalPrice} : {}),
    category,
    categoryBadge,
    shortDescription,
    description,
    rating,
    reviewCount,
    image: rawImage,
    gallery,
    colors: safeColors,
    sizes: safeSizes,
    isNew: Boolean(body['isNew']),
    isBestSeller: Boolean(body['isBestSeller']),
    materials,
    cushioning,
  };

  return {product};
}

// -----------------------------------------------------------------------------
// Public Storefront API Routes
// -----------------------------------------------------------------------------

app.get('/api/products', (_req, res) => {
  res.json({products: productsStore});
});

app.post('/api/newsletter', (req, res) => {
  const email = sanitizeText(req.body?.email, 254).toLowerCase();
  if (!isValidEmail(email)) {
    res.status(400).json({error: 'Please enter a valid email address.'});
    return;
  }

  const existing = subscribersStore.get(email);
  if (!existing) {
    subscribersStore.set(email, {
      email,
      subscribedAt: new Date().toISOString(),
    });
  }

  res.status(201).json({ok: true, email});
});

app.post('/api/orders', (req, res) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({error: 'Invalid order payload.'});
    return;
  }

  const customerRaw = body['customer'] as Record<string, unknown> | undefined;
  const itemsRaw = body['items'];

  if (!customerRaw || typeof customerRaw !== 'object') {
    res.status(400).json({error: 'Customer details are required.'});
    return;
  }
  if (!Array.isArray(itemsRaw) || itemsRaw.length === 0 || itemsRaw.length > 50) {
    res.status(400).json({error: 'Order must contain at least one item.'});
    return;
  }

  const fullName = sanitizeText(customerRaw['fullName'], 120);
  const email = sanitizeText(customerRaw['email'], 254).toLowerCase();
  const phone = sanitizeText(customerRaw['phone'], 40);
  const address = sanitizeText(customerRaw['address'], 240);
  const city = sanitizeText(customerRaw['city'], 80);
  const postalCode = sanitizeText(customerRaw['postalCode'], 24);
  const country = sanitizeText(customerRaw['country'], 80);
  const paymentMethod = customerRaw['paymentMethod'];

  if (!fullName || !isValidEmail(email) || !phone || !address || !city || !postalCode || !country) {
    res.status(400).json({error: 'Please complete all required shipping fields.'});
    return;
  }
  if (paymentMethod !== 'cod' && paymentMethod !== 'card' && paymentMethod !== 'paypal') {
    res.status(400).json({error: 'Invalid payment method.'});
    return;
  }

  const productMap = new Map(productsStore.map((p) => [p.id, p]));
  const verifiedItems: AdminOrderRecord['items'] = [];
  let subtotal = 0;

  for (const rawItem of itemsRaw) {
    if (!rawItem || typeof rawItem !== 'object') {
      res.status(400).json({error: 'Invalid order item.'});
      return;
    }
    const itemRec = rawItem as Record<string, unknown>;
    const productId = sanitizeText(itemRec['productId'], 80);
    const product = productMap.get(productId);
    if (!product) {
      res.status(400).json({error: 'One or more products in your bag are no longer available.'});
      return;
    }
    const quantity = Number(itemRec['quantity']);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      res.status(400).json({error: 'Invalid item quantity.'});
      return;
    }
    const selectedSize = Number(itemRec['selectedSize']);
    const safeSize = Number.isFinite(selectedSize) ? selectedSize : product.sizes[0] ?? 8;
    const selectedColor =
      sanitizeText(itemRec['selectedColor'], 50) || product.colors[0]?.name || 'Standard';

    subtotal += product.price * quantity;
    verifiedItems.push({
      productId: product.id,
      name: product.name,
      image: product.image,
      price: product.price,
      selectedSize: safeSize,
      selectedColor,
      quantity,
    });
  }

  subtotal = Math.round(subtotal * 100) / 100;
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  const total = Math.round((subtotal + shipping) * 100) / 100;
  const now = new Date();
  const orderId = `SC-${randomBytes(3).toString('hex').toUpperCase()}`;

  const order: AdminOrderRecord = {
    orderId,
    createdAt: now.toISOString(),
    date: now.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    items: verifiedItems,
    subtotal,
    shipping,
    discount: 0,
    total,
    status: 'Pending',
    customer: {
      fullName,
      email,
      phone,
      address,
      city,
      postalCode,
      country,
      paymentMethod,
    },
  };

  ordersStore.unshift(order);
  res.status(201).json({order});
});

// -----------------------------------------------------------------------------
// Admin Authentication Routes
// -----------------------------------------------------------------------------

app.get('/api/admin/status', (_req, res) => {
  const envConfig = getEnvAdminConfig();
  if (envConfig) {
    res.json({
      configured: true,
      needsSetup: false,
      authSource: 'env',
    });
    return;
  }
  if (claimedAdmin) {
    res.json({
      configured: true,
      needsSetup: false,
      authSource: 'setup',
    });
    return;
  }
  res.json({
    configured: false,
    needsSetup: true,
    authSource: 'setup',
  });
});

app.post('/api/admin/setup', (req, res) => {
  if (getEnvAdminConfig() || claimedAdmin) {
    res.status(409).json({
      error: 'Admin account is already configured. Please sign in instead.',
    });
    return;
  }

  const email = sanitizeText(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email)) {
    res.status(400).json({error: 'Please enter a valid admin email address.'});
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({error: 'Admin password must be between 8 and 128 characters.'});
    return;
  }

  const salt = randomBytes(16).toString('hex');
  const hash = hashPasswordWithSalt(password, salt);
  claimedAdmin = {email, salt, hash};

  const session = createSession(email, 'setup');
  res.status(201).json({
    token: session.token,
    email: session.email,
    authSource: session.authSource,
    expiresAt: session.expiresAt,
  });
});

app.post('/api/admin/login', (req, res) => {
  const clientIp = req.ip || 'unknown';
  if (!checkLoginRateLimit(clientIp)) {
    res.status(429).json({
      error: 'Too many failed attempts. Please wait 15 minutes and try again.',
    });
    return;
  }

  const email = sanitizeText(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({error: 'Email and password are required.'});
    return;
  }

  const envConfig = getEnvAdminConfig();
  if (envConfig) {
    const emailMatches = envConfig.email
      ? safeEqualsString(email, envConfig.email)
      : isValidEmail(email);
    const passwordMatches = safeEqualsString(password, envConfig.password);
    if (!emailMatches || !passwordMatches) {
      recordFailedLogin(clientIp);
      res.status(401).json({error: 'Invalid email or password.'});
      return;
    }
    loginAttempts.delete(clientIp);
    const session = createSession(envConfig.email || email, 'env');
    res.json({
      token: session.token,
      email: session.email,
      authSource: session.authSource,
      expiresAt: session.expiresAt,
    });
    return;
  }

  if (!claimedAdmin) {
    res.status(409).json({
      error: 'Admin account has not been set up yet. Complete initial setup first.',
    });
    return;
  }

  const emailMatches = safeEqualsString(email, claimedAdmin.email);
  const passwordMatches = verifyPasswordHash(password, claimedAdmin);
  if (!emailMatches || !passwordMatches) {
    recordFailedLogin(clientIp);
    res.status(401).json({error: 'Invalid email or password.'});
    return;
  }

  loginAttempts.delete(clientIp);
  const session = createSession(claimedAdmin.email, 'setup');
  res.json({
    token: session.token,
    email: session.email,
    authSource: session.authSource,
    expiresAt: session.expiresAt,
  });
});

app.post('/api/admin/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    activeSessions.delete(token);
  }
  res.json({ok: true});
});

app.get('/api/admin/me', requireAdmin, (_req, res) => {
  const session = res.locals['adminSession'] as AdminSession;
  res.json({
    email: session.email,
    authSource: session.authSource,
    expiresAt: session.expiresAt,
  });
});

app.post('/api/admin/change-password', requireAdmin, (req, res) => {
  const session = res.locals['adminSession'] as AdminSession;
  if (session.authSource === 'env' || getEnvAdminConfig()) {
    res.status(400).json({
      error:
        'Credentials are managed via environment secrets (ADMIN_EMAIL / ADMIN_PASSWORD). Update them in Settings → Secrets.',
    });
    return;
  }
  if (!claimedAdmin) {
    res.status(400).json({error: 'Admin account is not initialized.'});
    return;
  }

  const currentPassword =
    typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!verifyPasswordHash(currentPassword, claimedAdmin)) {
    res.status(401).json({error: 'Current password is incorrect.'});
    return;
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({error: 'New password must be between 8 and 128 characters.'});
    return;
  }

  const salt = randomBytes(16).toString('hex');
  claimedAdmin = {
    email: claimedAdmin.email,
    salt,
    hash: hashPasswordWithSalt(newPassword, salt),
  };

  // Revoke all other sessions
  for (const token of activeSessions.keys()) {
    if (token !== session.token) {
      activeSessions.delete(token);
    }
  }

  res.json({ok: true});
});

// -----------------------------------------------------------------------------
// Protected Admin API Routes
// -----------------------------------------------------------------------------

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const session = res.locals['adminSession'] as AdminSession;
  const categoryCounts = new Map<string, number>();
  for (const p of productsStore) {
    categoryCounts.set(p.category, (categoryCounts.get(p.category) ?? 0) + 1);
  }

  const totalRevenue = ordersStore
    .filter((o) => o.status !== 'Cancelled')
    .reduce((sum, o) => sum + o.total, 0);

  const overview: AdminOverview = {
    totalProducts: productsStore.length,
    newArrivalsCount: productsStore.filter((p) => p.isNew).length,
    bestSellersCount: productsStore.filter((p) => p.isBestSeller).length,
    totalOrders: ordersStore.length,
    pendingOrders: ordersStore.filter((o) => o.status === 'Pending').length,
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    totalSubscribers: subscribersStore.size,
    recentOrders: ordersStore.slice(0, 6),
    categoryBreakdown: Array.from(categoryCounts.entries()).map(([category, count]) => ({
      category,
      count,
    })),
    authSource: session.authSource,
  };

  res.json(overview);
});

app.get('/api/admin/products', requireAdmin, (_req, res) => {
  res.json({products: productsStore});
});

app.post('/api/admin/products', requireAdmin, (req, res) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({error: 'Invalid product payload.'});
    return;
  }

  const {product, error} = parseProductInput(body);
  if (error || !product) {
    res.status(400).json({error: error ?? 'Invalid product details.'});
    return;
  }

  productsStore = [product, ...productsStore];
  res.status(201).json({product, products: productsStore});
});

app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
  const id = sanitizeText(req.params['id'], 100);
  const idx = productsStore.findIndex((p) => p.id === id);
  if (idx === -1) {
    res.status(404).json({error: 'Product not found.'});
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({error: 'Invalid product payload.'});
    return;
  }

  const {product, error} = parseProductInput(body, id);
  if (error || !product) {
    res.status(400).json({error: error ?? 'Invalid product details.'});
    return;
  }

  productsStore[idx] = product;
  res.json({product, products: productsStore});
});

app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  const id = sanitizeText(req.params['id'], 100);
  const exists = productsStore.some((p) => p.id === id);
  if (!exists) {
    res.status(404).json({error: 'Product not found.'});
    return;
  }

  productsStore = productsStore.filter((p) => p.id !== id);
  res.json({ok: true, products: productsStore});
});

app.get('/api/admin/orders', requireAdmin, (_req, res) => {
  res.json({orders: ordersStore});
});

app.patch('/api/admin/orders/:orderId/status', requireAdmin, (req, res) => {
  const orderId = sanitizeText(req.params['orderId'], 64);
  const status = sanitizeText(req.body?.status, 32) as OrderStatus;
  if (!ALLOWED_ORDER_STATUSES.includes(status)) {
    res.status(400).json({error: 'Invalid order status.'});
    return;
  }

  const order = ordersStore.find((o) => o.orderId === orderId);
  if (!order) {
    res.status(404).json({error: 'Order not found.'});
    return;
  }

  order.status = status;
  res.json({order});
});

app.delete('/api/admin/orders/:orderId', requireAdmin, (req, res) => {
  const orderId = sanitizeText(req.params['orderId'], 64);
  const idx = ordersStore.findIndex((o) => o.orderId === orderId);
  if (idx === -1) {
    res.status(404).json({error: 'Order not found.'});
    return;
  }
  ordersStore.splice(idx, 1);
  res.json({ok: true});
});

app.get('/api/admin/subscribers', requireAdmin, (_req, res) => {
  const list = Array.from(subscribersStore.values()).sort((a, b) =>
    b.subscribedAt.localeCompare(a.subscribedAt),
  );
  res.json({subscribers: list});
});

app.delete('/api/admin/subscribers/:email', requireAdmin, (req, res) => {
  let decoded = '';
  try {
    decoded = decodeURIComponent(String(req.params['email'] ?? ''));
  } catch {
    res.status(400).json({error: 'Invalid email parameter.'});
    return;
  }
  const email = sanitizeText(decoded, 254).toLowerCase();
  if (!subscribersStore.has(email)) {
    res.status(404).json({error: 'Subscriber not found.'});
    return;
  }
  subscribersStore.delete(email);
  res.json({ok: true});
});

// Return JSON 404 for unknown API paths rather than rendering HTML
app.use('/api', (_req, res) => {
  res.status(404).json({error: 'API endpoint not found.'});
});

// Return clean JSON errors for malformed JSON or unexpected API failures
app.use('/api', (err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (
    err &&
    typeof err === 'object' &&
    'type' in err &&
    (err as {type?: unknown}).type === 'entity.parse.failed'
  ) {
    res.status(400).json({error: 'Invalid JSON request body.'});
    return;
  }
  console.error('[API Error]', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({error: 'Internal server error. Please try again.'});
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
