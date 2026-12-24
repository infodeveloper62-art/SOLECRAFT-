import { Injectable, inject, signal } from '@angular/core';
import type {
  AdminOrderRecord,
  AdminOverview,
  NewsletterSubscriber,
  OrderStatus,
  Product,
} from '../models';
import { StoreService } from './store';

export interface AdminStatusResponse {
  configured: boolean;
  needsSetup: boolean;
  authSource: 'env' | 'setup';
}

export interface AdminAuthResponse {
  token: string;
  email: string;
  authSource: 'env' | 'setup';
  expiresAt: number;
}

@Injectable({
  providedIn: 'root',
})
export class AdminService {
  private readonly store = inject(StoreService);

  // Session token held strictly in memory (never localStorage or sessionStorage)
  private readonly tokenSignal = signal<string | null>(null);

  readonly isAuthenticated = signal<boolean>(false);
  readonly adminEmail = signal<string>('');
  readonly authSource = signal<'env' | 'setup'>('setup');
  readonly statusLoaded = signal<boolean>(false);
  readonly needsSetup = signal<boolean>(false);

  readonly overview = signal<AdminOverview | null>(null);
  readonly products = signal<Product[]>([]);
  readonly orders = signal<AdminOrderRecord[]>([]);
  readonly subscribers = signal<NewsletterSubscriber[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string>('');

  private authHeaders(hasBody = false): Record<string, string> {
    const token = this.tokenSignal();
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (hasBody) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  private async request<T>(url: string, options: RequestInit = {}, retryCount = 0): Promise<T> {
    const hasBody = options.body !== undefined && options.body !== null;
    let res: Response;
    try {
      res = await fetch(url, {
        ...options,
        credentials: 'same-origin',
        headers: {
          ...this.authHeaders(hasBody),
          ...(options.headers as Record<string, string> | undefined),
        },
      });
    } catch {
      if (retryCount < 1) {
        await new Promise((r) => setTimeout(r, 1200));
        return this.request<T>(url, options, retryCount + 1);
      }
      throw new Error('Could not connect to the server. Please check your connection and try again.');
    }

    if ((res.status === 502 || res.status === 503 || res.status === 504) && retryCount < 1) {
      await new Promise((r) => setTimeout(r, 1200));
      return this.request<T>(url, options, retryCount + 1);
    }

    const contentType = res.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');
    const data = isJson ? await res.json().catch(() => ({})) : {};

    if (res.status === 401 && this.isAuthenticated()) {
      this.clearSession();
    }
    if (!res.ok) {
      if (typeof (data as { error?: unknown }).error === 'string') {
        throw new Error((data as { error: string }).error);
      }
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        throw new Error('Server is restarting or busy. Please wait a few seconds and try again.');
      }
      if (res.status === 403) {
        throw new Error('Access blocked (403). Please refresh the page and try again.');
      }
      if (res.status === 405) {
        throw new Error(
          'Admin API blocked on this URL (405 Method Not Allowed). This URL appears to be serving static files without the backend server. Please open /admin on the live app preview URL or re-publish the app.',
        );
      }
      if (res.status === 404) {
        throw new Error('Admin API endpoint not found (404). Please refresh the page.');
      }
      throw new Error(`Request failed (${res.status}). Please try again.`);
    }
    if (!isJson) {
      throw new Error('Unexpected server response. Please refresh the page and try again.');
    }
    return data as T;
  }

  private setSession(auth: AdminAuthResponse): void {
    this.tokenSignal.set(auth.token);
    this.adminEmail.set(auth.email);
    this.authSource.set(auth.authSource);
    this.isAuthenticated.set(true);
    this.needsSetup.set(false);
    this.errorMessage.set('');
  }

  private clearSession(): void {
    this.tokenSignal.set(null);
    this.adminEmail.set('');
    this.isAuthenticated.set(false);
    this.overview.set(null);
    this.orders.set([]);
    this.subscribers.set([]);
  }

  async checkStatus(): Promise<void> {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      const status = await this.request<AdminStatusResponse>('/api/admin/status');
      this.needsSetup.set(status.needsSetup);
      this.authSource.set(status.authSource);
    } catch {
      this.errorMessage.set('Unable to reach server status endpoint.');
    } finally {
      this.statusLoaded.set(true);
    }
  }

  async setupAdmin(email: string, password: string): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set('');
    try {
      const auth = await this.request<AdminAuthResponse>('/api/admin/setup', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      this.setSession(auth);
      await this.refreshAll();
    } catch (err) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Setup failed.');
      throw err;
    } finally {
      this.isLoading.set(false);
    }
  }

  async login(email: string, password: string): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set('');
    try {
      const auth = await this.request<AdminAuthResponse>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      this.setSession(auth);
      await this.refreshAll();
    } catch (err) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Invalid credentials.');
      throw err;
    } finally {
      this.isLoading.set(false);
    }
  }

  async logout(): Promise<void> {
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: this.authHeaders(),
      });
    } catch {
      // ignore network errors during sign-out
    }
    this.clearSession();
    await this.checkStatus();
  }

  async refreshAll(): Promise<void> {
    if (!this.isAuthenticated()) {
      return;
    }
    this.isLoading.set(true);
    try {
      const [overview, prodRes, orderRes, subRes] = await Promise.all([
        this.request<AdminOverview>('/api/admin/overview'),
        this.request<{ products: Product[] }>('/api/admin/products'),
        this.request<{ orders: AdminOrderRecord[] }>('/api/admin/orders'),
        this.request<{ subscribers: NewsletterSubscriber[] }>('/api/admin/subscribers'),
      ]);
      this.overview.set(overview);
      this.products.set(prodRes.products);
      this.store.syncProducts(prodRes.products);
      this.orders.set(orderRes.orders);
      this.subscribers.set(subRes.subscribers);
    } catch (err) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      this.isLoading.set(false);
    }
  }

  async createProduct(payload: Partial<Product>): Promise<Product> {
    const res = await this.request<{ product: Product; products: Product[] }>(
      '/api/admin/products',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    this.products.set(res.products);
    this.store.syncProducts(res.products);
    await this.refreshOverviewOnly();
    return res.product;
  }

  async updateProduct(id: string, payload: Partial<Product>): Promise<Product> {
    const res = await this.request<{ product: Product; products: Product[] }>(
      `/api/admin/products/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
    this.products.set(res.products);
    this.store.syncProducts(res.products);
    await this.refreshOverviewOnly();
    return res.product;
  }

  async deleteProduct(id: string): Promise<void> {
    const res = await this.request<{ ok: boolean; products: Product[] }>(
      `/api/admin/products/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
    this.products.set(res.products);
    this.store.syncProducts(res.products);
    await this.refreshOverviewOnly();
  }

  async updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
    const res = await this.request<{ order: AdminOrderRecord }>(
      `/api/admin/orders/${encodeURIComponent(orderId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    );
    this.orders.update((list) =>
      list.map((o) => (o.orderId === orderId ? res.order : o)),
    );
    await this.refreshOverviewOnly();
  }

  async deleteOrder(orderId: string): Promise<void> {
    await this.request<{ ok: boolean }>(
      `/api/admin/orders/${encodeURIComponent(orderId)}`,
      { method: 'DELETE' },
    );
    this.orders.update((list) => list.filter((o) => o.orderId !== orderId));
    await this.refreshOverviewOnly();
  }

  async deleteSubscriber(email: string): Promise<void> {
    await this.request<{ ok: boolean }>(
      `/api/admin/subscribers/${encodeURIComponent(email)}`,
      { method: 'DELETE' },
    );
    this.subscribers.update((list) => list.filter((s) => s.email !== email));
    await this.refreshOverviewOnly();
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await this.request<{ ok: boolean }>('/api/admin/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }

  private async refreshOverviewOnly(): Promise<void> {
    if (!this.isAuthenticated()) {
      return;
    }
    try {
      const overview = await this.request<AdminOverview>('/api/admin/overview');
      this.overview.set(overview);
    } catch {
      // ignore silent refresh errors
    }
  }
}
