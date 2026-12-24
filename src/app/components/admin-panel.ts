import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AdminOrderRecord, OrderStatus, Product } from '../models';
import { AdminService } from '../services/admin';

type AdminTab = 'overview' | 'products' | 'orders' | 'subscribers' | 'settings';

const LOCAL_IMAGES = [
  { label: 'Aero Runner', url: '/images/product_aero_runner_1790699507913.jpg' },
  { label: 'Classic Court', url: '/images/product_classic_court_1790699554540.jpg' },
  { label: 'Cloud Step', url: '/images/product_cloud_step_1790699523417.jpg' },
  { label: 'Velocity Pro', url: '/images/product_velocity_pro_1790699539307.jpg' },
  { label: 'Lifestyle', url: '/images/category_lifestyle_sneaker_1790699438751.jpg' },
  { label: 'New Arrivals', url: '/images/category_new_arrivals_1790699454744.jpg' },
  { label: 'Running', url: '/images/category_running_sneaker_1790699422343.jpg' },
  { label: 'Hero Lifestyle', url: '/images/hero_sneaker_lifestyle_1790699402771.jpg' },
  { label: 'Craftsmanship', url: '/images/craftsmanship_about_sneaker_1790699468947.jpg' },
];

@Component({
  selector: 'app-admin-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule, RouterLink],
  template: `
    <div class="min-h-screen bg-[#F7F3ED] text-[#241B14]">
      <!-- Loading Initial Status -->
      @if (!admin.statusLoaded()) {
        <div class="min-h-screen flex items-center justify-center p-6">
          <div class="flex flex-col items-center gap-3 text-center">
            <span class="font-serif text-3xl font-bold tracking-tight text-[#241B14]">
              SOLECRAFT
            </span>
            <p class="text-xs uppercase tracking-[0.25em] text-[#806345]">
              Verifying Atelier Access…
            </p>
          </div>
        </div>
      } @else if (!admin.isAuthenticated()) {
        <!-- ================================================================ -->
        <!-- AUTHENTICATION SCREEN (First-Run Setup OR Sign In)               -->
        <!-- ================================================================ -->
        <div class="min-h-screen flex flex-col lg:flex-row">
          <!-- Left Editorial Brand Column -->
          <div class="hidden lg:flex lg:w-1/2 bg-[#241B14] text-[#F7F3ED] relative overflow-hidden p-12 xl:p-16 flex-col justify-between">
            <img
              src="/images/craftsmanship_about_sneaker_1790699468947.jpg"
              alt="SOLECRAFT Atelier"
              referrerpolicy="no-referrer"
              class="absolute inset-0 w-full h-full object-cover opacity-20"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-[#241B14] via-[#241B14]/80 to-[#4B3928]/60"></div>

            <div class="relative z-10">
              <span class="font-serif text-3xl font-bold tracking-tight text-white">
                SOLECRAFT
              </span>
              <p class="text-[10px] uppercase tracking-[0.3em] text-[#E9DFD2]/80 mt-1">
                Private Atelier Administration
              </p>
            </div>

            <div class="relative z-10 max-w-md">
              <h1 class="font-serif text-4xl xl:text-5xl font-bold leading-tight text-white mb-4">
                Curate every collection, order, and drop.
              </h1>
              <p class="text-sm text-[#E9DFD2]/80 leading-relaxed">
                This portal is intentionally unlisted from the public storefront and protected by server-verified authentication.
              </p>
            </div>

            <div class="relative z-10 flex items-center gap-3 text-xs text-[#E9DFD2]/70">
              <mat-icon class="text-base text-[#E9DFD2]">shield</mat-icon>
              <span>Server-side session verification · Zero client credential storage</span>
            </div>
          </div>

          <!-- Right Auth Form Column -->
          <div class="flex-1 flex items-center justify-center p-5 sm:p-10">
            <div class="w-full max-w-md bg-white border border-[#E5DACF] rounded-3xl p-6 sm:p-9 shadow-xl">
              <div class="flex items-center justify-between mb-6">
                <div>
                  <span class="text-[10px] font-bold uppercase tracking-[0.26em] text-[#806345] block">
                    {{ admin.needsSetup() ? 'First-Run Configuration' : 'Restricted Portal' }}
                  </span>
                  <h2 class="font-serif text-2xl sm:text-3xl font-bold text-[#241B14] mt-1">
                    {{ admin.needsSetup() ? 'Claim Admin Access' : 'Admin Sign In' }}
                  </h2>
                </div>
                <div class="w-11 h-11 rounded-2xl bg-[#E9DFD2]/70 text-[#4B3928] flex items-center justify-center shrink-0">
                  <mat-icon>{{ admin.needsSetup() ? 'admin_panel_settings' : 'lock' }}</mat-icon>
                </div>
              </div>

              @if (admin.needsSetup()) {
                <p class="text-xs text-[#4B3928]/85 bg-[#F7F3ED] border border-[#E5DACF] rounded-xl p-3.5 mb-5 leading-relaxed">
                  No admin password is set yet on the server. Enter your admin email and password once to securely hash and activate this panel. For permanent deployment config, add <span class="font-mono font-semibold">ADMIN_EMAIL</span> and <span class="font-mono font-semibold">ADMIN_PASSWORD</span> in Settings → Secrets.
                </p>
              } @else {
                <p class="text-xs text-[#806345] mb-5">
                  Sign in with your administrator email and password to manage SOLECRAFT.
                </p>
              }

              @if (admin.errorMessage()) {
                <div
                  role="alert"
                  class="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2"
                >
                  <mat-icon class="text-base text-red-600 shrink-0">error_outline</mat-icon>
                  <span>{{ admin.errorMessage() }}</span>
                </div>
              }

              @if (admin.needsSetup()) {
                <!-- Initial One-Time Setup Form -->
                <form [formGroup]="setupForm" (ngSubmit)="onSetupSubmit()" class="space-y-4">
                  <div>
                    <label for="setup-email" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1.5">
                      Admin Email
                    </label>
                    <input
                      id="setup-email"
                      type="email"
                      formControlName="email"
                      autocomplete="email"
                      placeholder="you@domain.com"
                      class="w-full px-3.5 py-3 bg-[#F7F3ED]/60 border border-[#E5DACF] rounded-xl text-sm text-[#241B14] focus:outline-none focus:border-[#4B3928] focus:ring-1 focus:ring-[#4B3928]"
                    />
                    @if (setupForm.controls.email.touched && setupForm.controls.email.invalid) {
                      <span class="text-[11px] text-red-600 mt-1 block">Enter a valid email address.</span>
                    }
                  </div>

                  <div>
                    <label for="setup-password" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1.5">
                      Create Password
                    </label>
                    <div class="relative">
                      <input
                        id="setup-password"
                        [type]="showPassword() ? 'text' : 'password'"
                        formControlName="password"
                        autocomplete="new-password"
                        placeholder="Minimum 8 characters"
                        class="w-full pl-3.5 pr-11 py-3 bg-[#F7F3ED]/60 border border-[#E5DACF] rounded-xl text-sm text-[#241B14] focus:outline-none focus:border-[#4B3928] focus:ring-1 focus:ring-[#4B3928]"
                      />
                      <button
                        type="button"
                        (click)="showPassword.set(!showPassword())"
                        class="absolute inset-y-0 right-0 px-3 flex items-center text-[#806345] hover:text-[#241B14] cursor-pointer"
                        [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                      >
                        <mat-icon class="text-lg">{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon>
                      </button>
                    </div>
                    @if (setupForm.controls.password.touched && setupForm.controls.password.invalid) {
                      <span class="text-[11px] text-red-600 mt-1 block">Password must be at least 8 characters.</span>
                    }
                  </div>

                  <div>
                    <label for="setup-confirm" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1.5">
                      Confirm Password
                    </label>
                    <input
                      id="setup-confirm"
                      [type]="showPassword() ? 'text' : 'password'"
                      formControlName="confirmPassword"
                      autocomplete="new-password"
                      placeholder="Re-enter password"
                      class="w-full px-3.5 py-3 bg-[#F7F3ED]/60 border border-[#E5DACF] rounded-xl text-sm text-[#241B14] focus:outline-none focus:border-[#4B3928] focus:ring-1 focus:ring-[#4B3928]"
                    />
                    @if (setupMismatchError()) {
                      <span class="text-[11px] text-red-600 mt-1 block">{{ setupMismatchError() }}</span>
                    }
                  </div>

                  <button
                    type="submit"
                    [disabled]="admin.isLoading()"
                    class="w-full py-3.5 bg-[#4B3928] hover:bg-[#382B1E] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold uppercase tracking-widest rounded-xl transition-all shadow-md cursor-pointer flex items-center justify-center gap-2"
                  >
                    <mat-icon class="text-base">verified_user</mat-icon>
                    <span>{{ admin.isLoading() ? 'Configuring…' : 'Activate Admin Panel' }}</span>
                  </button>
                </form>
              } @else {
                <!-- Standard Sign In Form -->
                <form [formGroup]="loginForm" (ngSubmit)="onLoginSubmit()" class="space-y-4">
                  <div>
                    <label for="login-email" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      formControlName="email"
                      autocomplete="email"
                      placeholder="admin@example.com"
                      class="w-full px-3.5 py-3 bg-[#F7F3ED]/60 border border-[#E5DACF] rounded-xl text-sm text-[#241B14] focus:outline-none focus:border-[#4B3928] focus:ring-1 focus:ring-[#4B3928]"
                    />
                    @if (loginForm.controls.email.touched && loginForm.controls.email.invalid) {
                      <span class="text-[11px] text-red-600 mt-1 block">Please enter a valid email address.</span>
                    }
                  </div>

                  <div>
                    <label for="login-password" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1.5">
                      Password
                    </label>
                    <div class="relative">
                      <input
                        id="login-password"
                        [type]="showPassword() ? 'text' : 'password'"
                        formControlName="password"
                        autocomplete="current-password"
                        placeholder="Enter password"
                        class="w-full pl-3.5 pr-11 py-3 bg-[#F7F3ED]/60 border border-[#E5DACF] rounded-xl text-sm text-[#241B14] focus:outline-none focus:border-[#4B3928] focus:ring-1 focus:ring-[#4B3928]"
                      />
                      <button
                        type="button"
                        (click)="showPassword.set(!showPassword())"
                        class="absolute inset-y-0 right-0 px-3 flex items-center text-[#806345] hover:text-[#241B14] cursor-pointer"
                        [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                      >
                        <mat-icon class="text-lg">{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon>
                      </button>
                    </div>
                    @if (loginForm.controls.password.touched && loginForm.controls.password.invalid) {
                      <span class="text-[11px] text-red-600 mt-1 block">Password is required.</span>
                    }
                  </div>

                  <button
                    type="submit"
                    [disabled]="admin.isLoading()"
                    class="w-full py-3.5 bg-[#4B3928] hover:bg-[#382B1E] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold uppercase tracking-widest rounded-xl transition-all shadow-md cursor-pointer flex items-center justify-center gap-2"
                  >
                    <mat-icon class="text-base">login</mat-icon>
                    <span>{{ admin.isLoading() ? 'Signing In…' : 'Sign In' }}</span>
                  </button>
                </form>
              }

              <div class="mt-6 pt-5 border-t border-[#E5DACF] flex items-center justify-between text-xs text-[#806345]">
                <a
                  routerLink="/"
                  class="inline-flex items-center gap-1.5 hover:text-[#241B14] transition-colors font-medium"
                >
                  <mat-icon class="text-sm">arrow_back</mat-icon>
                  <span>Back to Storefront</span>
                </a>
                <span class="text-[11px] opacity-80">SOLECRAFT</span>
              </div>
            </div>
          </div>
        </div>
      } @else {
        <!-- ================================================================ -->
        <!-- AUTHENTICATED ADMIN WORKSPACE                                    -->
        <!-- ================================================================ -->
        <div class="min-h-screen flex flex-col lg:flex-row">
          <!-- Desktop Sidebar -->
          <aside class="hidden lg:flex lg:w-64 xl:w-72 bg-[#241B14] text-[#F7F3ED] flex-col shrink-0 border-r border-white/10">
            <div class="p-6 border-b border-white/10">
              <span class="font-serif text-2xl font-bold tracking-tight text-white block">
                SOLECRAFT
              </span>
              <span class="text-[10px] uppercase tracking-[0.26em] text-[#E9DFD2]/70">
                Admin Atelier
              </span>
            </div>

            <nav class="flex-1 p-4 space-y-1.5" aria-label="Admin sections">
              @for (item of navItems; track item.id) {
                <button
                  type="button"
                  (click)="activeTab.set(item.id)"
                  class="w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-all cursor-pointer"
                  [class]="
                    activeTab() === item.id
                      ? 'bg-[#4B3928] text-white shadow-sm'
                      : 'text-[#E9DFD2]/80 hover:bg-white/10 hover:text-white'
                  "
                >
                  <span class="flex items-center gap-3">
                    <mat-icon class="text-lg">{{ item.icon }}</mat-icon>
                    <span>{{ item.label }}</span>
                  </span>
                  @if (item.id === 'orders' && (admin.overview()?.pendingOrders ?? 0) > 0) {
                    <span class="bg-[#C47D3B] text-white text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums">
                      {{ admin.overview()?.pendingOrders }}
                    </span>
                  }
                </button>
              }
            </nav>

            <div class="p-4 border-t border-white/10 space-y-3">
              <div class="px-3 py-2 rounded-xl bg-white/5 text-xs">
                <p class="text-[10px] uppercase tracking-wider text-[#E9DFD2]/60">Signed in as</p>
                <p class="font-medium text-white truncate mt-0.5">{{ admin.adminEmail() }}</p>
              </div>
              <a
                routerLink="/"
                class="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-[#E9DFD2] transition-colors"
              >
                <mat-icon class="text-sm">open_in_new</mat-icon>
                <span>View Storefront</span>
              </a>
              <button
                type="button"
                (click)="onLogout()"
                class="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-white/15 hover:bg-red-500/20 text-xs font-medium text-[#E9DFD2] hover:text-white transition-colors cursor-pointer"
              >
                <mat-icon class="text-sm">logout</mat-icon>
                <span>Sign Out</span>
              </button>
            </div>
          </aside>

          <!-- Main Content Area -->
          <div class="flex-1 flex flex-col min-w-0">
            <!-- Top Bar -->
            <header class="sticky top-0 z-30 bg-[#F7F3ED]/95 backdrop-blur-md border-b border-[#E5DACF] px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <span class="lg:hidden font-serif text-xl font-bold text-[#241B14]">
                  SOLECRAFT
                </span>
                <div class="hidden lg:block">
                  <h1 class="font-serif text-2xl font-bold text-[#241B14] leading-tight">
                    {{ activeTabTitle() }}
                  </h1>
                  <p class="text-xs text-[#806345]">
                    Live store management synchronized with the public storefront.
                  </p>
                </div>
              </div>

              <div class="flex items-center gap-2 sm:gap-3 shrink-0">
                <button
                  type="button"
                  (click)="onRefresh()"
                  class="px-3 py-2 rounded-xl bg-white border border-[#E5DACF] hover:border-[#4B3928] text-xs font-semibold text-[#241B14] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <mat-icon class="text-base">refresh</mat-icon>
                  <span class="hidden sm:inline">Refresh</span>
                </button>
                @if (activeTab() === 'products') {
                  <button
                    type="button"
                    (click)="openCreateProductModal()"
                    class="px-3.5 sm:px-4 py-2 rounded-xl bg-[#4B3928] hover:bg-[#382B1E] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
                  >
                    <mat-icon class="text-base">add</mat-icon>
                    <span>Add Sneaker</span>
                  </button>
                }
                <button
                  type="button"
                  (click)="onLogout()"
                  class="lg:hidden p-2 rounded-xl bg-white border border-[#E5DACF] text-[#4B3928] cursor-pointer"
                  aria-label="Sign out"
                >
                  <mat-icon class="text-lg">logout</mat-icon>
                </button>
              </div>
            </header>

            <!-- Mobile Tabs Strip -->
            <div class="lg:hidden bg-white border-b border-[#E5DACF] px-3 py-2 overflow-x-auto flex items-center gap-2">
              @for (item of navItems; track item.id) {
                <button
                  type="button"
                  (click)="activeTab.set(item.id)"
                  class="shrink-0 px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  [class]="
                    activeTab() === item.id
                      ? 'bg-[#4B3928] text-white'
                      : 'bg-[#F7F3ED] text-[#4B3928]'
                  "
                >
                  <mat-icon class="text-sm">{{ item.icon }}</mat-icon>
                  <span>{{ item.label }}</span>
                </button>
              }
            </div>

            <!-- Feedback Banner -->
            @if (feedbackMessage()) {
              <div class="px-4 sm:px-6 lg:px-8 pt-4">
                <div
                  class="p-3.5 rounded-xl text-xs font-medium flex items-center justify-between gap-3 border"
                  [class]="
                    feedbackType() === 'error'
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  "
                >
                  <span class="flex items-center gap-2">
                    <mat-icon class="text-base">
                      {{ feedbackType() === 'error' ? 'error_outline' : 'check_circle' }}
                    </mat-icon>
                    <span>{{ feedbackMessage() }}</span>
                  </span>
                  <button
                    type="button"
                    (click)="feedbackMessage.set('')"
                    class="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
                    aria-label="Dismiss notification"
                  >
                    <mat-icon class="text-sm">close</mat-icon>
                  </button>
                </div>
              </div>
            }

            <!-- Tab Content Body -->
            <main class="flex-1 p-4 sm:p-6 lg:p-8 space-y-6">
              <!-- ==================== OVERVIEW TAB ==================== -->
              @if (activeTab() === 'overview') {
                <div class="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
                  <div class="bg-white rounded-2xl border border-[#E5DACF] p-4 sm:p-6 shadow-xs">
                    <div class="flex items-center justify-between mb-3">
                      <span class="text-[11px] font-semibold uppercase tracking-wider text-[#806345]">Revenue</span>
                      <div class="w-9 h-9 rounded-xl bg-[#E9DFD2]/70 text-[#4B3928] flex items-center justify-center">
                        <mat-icon class="text-lg">payments</mat-icon>
                      </div>
                    </div>
                    <p class="font-serif text-2xl sm:text-3xl font-bold text-[#241B14] tabular-nums">
                      \${{ (admin.overview()?.totalRevenue ?? 0).toFixed(2) }}
                    </p>
                    <p class="text-[11px] text-[#806345] mt-1">Excluding cancelled orders</p>
                  </div>

                  <div class="bg-white rounded-2xl border border-[#E5DACF] p-4 sm:p-6 shadow-xs">
                    <div class="flex items-center justify-between mb-3">
                      <span class="text-[11px] font-semibold uppercase tracking-wider text-[#806345]">Orders</span>
                      <div class="w-9 h-9 rounded-xl bg-[#E9DFD2]/70 text-[#4B3928] flex items-center justify-center">
                        <mat-icon class="text-lg">shopping_bag</mat-icon>
                      </div>
                    </div>
                    <p class="font-serif text-2xl sm:text-3xl font-bold text-[#241B14] tabular-nums">
                      {{ admin.overview()?.totalOrders ?? 0 }}
                    </p>
                    <p class="text-[11px] text-[#806345] mt-1">
                      {{ admin.overview()?.pendingOrders ?? 0 }} pending fulfillment
                    </p>
                  </div>

                  <div class="bg-white rounded-2xl border border-[#E5DACF] p-4 sm:p-6 shadow-xs">
                    <div class="flex items-center justify-between mb-3">
                      <span class="text-[11px] font-semibold uppercase tracking-wider text-[#806345]">Sneakers</span>
                      <div class="w-9 h-9 rounded-xl bg-[#E9DFD2]/70 text-[#4B3928] flex items-center justify-center">
                        <mat-icon class="text-lg">inventory_2</mat-icon>
                      </div>
                    </div>
                    <p class="font-serif text-2xl sm:text-3xl font-bold text-[#241B14] tabular-nums">
                      {{ admin.overview()?.totalProducts ?? admin.products().length }}
                    </p>
                    <p class="text-[11px] text-[#806345] mt-1">
                      {{ admin.overview()?.newArrivalsCount ?? 0 }} new · {{ admin.overview()?.bestSellersCount ?? 0 }} best sellers
                    </p>
                  </div>

                  <div class="bg-white rounded-2xl border border-[#E5DACF] p-4 sm:p-6 shadow-xs">
                    <div class="flex items-center justify-between mb-3">
                      <span class="text-[11px] font-semibold uppercase tracking-wider text-[#806345]">Subscribers</span>
                      <div class="w-9 h-9 rounded-xl bg-[#E9DFD2]/70 text-[#4B3928] flex items-center justify-center">
                        <mat-icon class="text-lg">mail</mat-icon>
                      </div>
                    </div>
                    <p class="font-serif text-2xl sm:text-3xl font-bold text-[#241B14] tabular-nums">
                      {{ admin.overview()?.totalSubscribers ?? 0 }}
                    </p>
                    <p class="text-[11px] text-[#806345] mt-1">Private client dispatch list</p>
                  </div>
                </div>

                <div class="grid grid-cols-1 xl:grid-cols-12 gap-5">
                  <!-- Recent Orders -->
                  <div class="xl:col-span-8 bg-white rounded-2xl border border-[#E5DACF] p-5 sm:p-6 shadow-xs">
                    <div class="flex items-center justify-between mb-4">
                      <h2 class="font-serif text-xl font-bold text-[#241B14]">Recent Orders</h2>
                      <button
                        type="button"
                        (click)="activeTab.set('orders')"
                        class="text-xs font-semibold text-[#4B3928] hover:underline cursor-pointer"
                      >
                        Manage all
                      </button>
                    </div>

                    @if ((admin.overview()?.recentOrders ?? []).length === 0) {
                      <div class="py-12 text-center text-[#806345]">
                        <mat-icon class="text-4xl opacity-40 mb-2">receipt_long</mat-icon>
                        <p class="text-sm font-medium text-[#241B14]">No orders placed yet</p>
                        <p class="text-xs mt-1">Orders submitted from the storefront checkout will appear here automatically.</p>
                      </div>
                    } @else {
                      <div class="overflow-x-auto">
                        <table class="w-full text-left text-xs sm:text-sm">
                          <thead class="text-[11px] uppercase tracking-wider text-[#806345] border-b border-[#E5DACF]">
                            <tr>
                              <th class="pb-3 pr-3 font-semibold">Order</th>
                              <th class="pb-3 pr-3 font-semibold">Customer</th>
                              <th class="pb-3 pr-3 font-semibold">Total</th>
                              <th class="pb-3 font-semibold">Status</th>
                            </tr>
                          </thead>
                          <tbody class="divide-y divide-[#E5DACF]/60">
                            @for (order of admin.overview()?.recentOrders ?? []; track order.orderId) {
                              <tr>
                                <td class="py-3 pr-3 font-mono text-xs font-bold text-[#241B14]">{{ order.orderId }}</td>
                                <td class="py-3 pr-3">
                                  <p class="font-medium text-[#241B14]">{{ order.customer.fullName }}</p>
                                  <p class="text-[11px] text-[#806345]">{{ order.date }}</p>
                                </td>
                                <td class="py-3 pr-3 font-semibold tabular-nums">\${{ order.total.toFixed(2) }}</td>
                                <td class="py-3">
                                  <span
                                    class="inline-flex px-2.5 py-1 rounded-full text-[11px] font-semibold"
                                    [class]="statusBadgeClass(order.status)"
                                  >
                                    {{ order.status }}
                                  </span>
                                </td>
                              </tr>
                            }
                          </tbody>
                        </table>
                      </div>
                    }
                  </div>

                  <!-- Category Mix -->
                  <div class="xl:col-span-4 bg-white rounded-2xl border border-[#E5DACF] p-5 sm:p-6 shadow-xs">
                    <h2 class="font-serif text-xl font-bold text-[#241B14] mb-4">Catalog Breakdown</h2>
                    <div class="space-y-3.5">
                      @for (item of admin.overview()?.categoryBreakdown ?? []; track item.category) {
                        <div>
                          <div class="flex items-center justify-between text-xs mb-1">
                            <span class="font-medium text-[#241B14]">{{ item.category }}</span>
                            <span class="font-bold text-[#806345] tabular-nums">{{ item.count }}</span>
                          </div>
                          <div class="w-full h-2 rounded-full bg-[#F7F3ED] overflow-hidden">
                            <div
                              class="h-full bg-[#4B3928] rounded-full transition-all duration-300"
                              [style.width.%]="categoryPercent(item.count)"
                            ></div>
                          </div>
                        </div>
                      }
                    </div>

                    <div class="mt-6 pt-5 border-t border-[#E5DACF]">
                      <button
                        type="button"
                        (click)="activeTab.set('products'); openCreateProductModal()"
                        class="w-full py-3 rounded-xl bg-[#4B3928] hover:bg-[#382B1E] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors"
                      >
                        Add New Sneaker Drop
                      </button>
                    </div>
                  </div>
                </div>
              }

              <!-- ==================== PRODUCTS TAB ==================== -->
              @if (activeTab() === 'products') {
                <div class="bg-white rounded-2xl border border-[#E5DACF] p-4 sm:p-6 shadow-xs space-y-5">
                  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div class="relative flex-1 max-w-md">
                      <mat-icon class="absolute left-3 top-1/2 -translate-y-1/2 text-[#806345] text-lg">search</mat-icon>
                      <input
                        type="text"
                        [value]="productSearch()"
                        (input)="productSearch.set($any($event.target).value)"
                        placeholder="Search sneakers by name or category…"
                        class="w-full pl-10 pr-4 py-2.5 bg-[#F7F3ED]/70 border border-[#E5DACF] rounded-xl text-sm text-[#241B14] focus:outline-none focus:border-[#4B3928]"
                      />
                    </div>
                    <select
                      [value]="productCategoryFilter()"
                      (change)="productCategoryFilter.set($any($event.target).value)"
                      class="px-3.5 py-2.5 bg-[#F7F3ED]/70 border border-[#E5DACF] rounded-xl text-xs font-semibold text-[#241B14] focus:outline-none focus:border-[#4B3928]"
                    >
                      <option value="All">All Categories ({{ admin.products().length }})</option>
                      @for (cat of categories; track cat) {
                        <option [value]="cat">{{ cat }}</option>
                      }
                    </select>
                  </div>

                  <div class="overflow-x-auto">
                    <table class="w-full text-left text-xs sm:text-sm">
                      <thead class="text-[11px] uppercase tracking-wider text-[#806345] border-b border-[#E5DACF]">
                        <tr>
                          <th class="pb-3 pr-4 font-semibold">Sneaker</th>
                          <th class="pb-3 pr-4 font-semibold">Category</th>
                          <th class="pb-3 pr-4 font-semibold">Price</th>
                          <th class="pb-3 pr-4 font-semibold">Badges</th>
                          <th class="pb-3 text-right font-semibold">Actions</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-[#E5DACF]/60">
                        @for (prod of filteredAdminProducts(); track prod.id) {
                          <tr class="hover:bg-[#F7F3ED]/40 transition-colors">
                            <td class="py-3 pr-4">
                              <div class="flex items-center gap-3 min-w-[200px]">
                                <img
                                  [src]="prod.image"
                                  [alt]="prod.name"
                                  referrerpolicy="no-referrer"
                                  class="w-12 h-12 rounded-xl object-cover bg-[#F7F3ED] border border-[#E5DACF] shrink-0"
                                />
                                <div class="min-w-0">
                                  <p class="font-serif font-bold text-[#241B14] truncate">{{ prod.name }}</p>
                                  <p class="text-[11px] text-[#806345] truncate max-w-[240px]">{{ prod.shortDescription }}</p>
                                </div>
                              </div>
                            </td>
                            <td class="py-3 pr-4 text-xs font-medium text-[#4B3928]">{{ prod.category }}</td>
                            <td class="py-3 pr-4 tabular-nums">
                              <span class="font-bold text-[#241B14]">\${{ prod.price.toFixed(2) }}</span>
                              @if (prod.originalPrice) {
                                <span class="block text-[11px] text-[#806345]/70 line-through">\${{ prod.originalPrice.toFixed(2) }}</span>
                              }
                            </td>
                            <td class="py-3 pr-4">
                              <div class="flex flex-wrap gap-1">
                                @if (prod.isNew) {
                                  <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">New</span>
                                }
                                @if (prod.isBestSeller) {
                                  <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E9DFD2] text-[#4B3928]">Best Seller</span>
                                }
                              </div>
                            </td>
                            <td class="py-3 text-right">
                              @if (confirmDeleteProductId() === prod.id) {
                                <div class="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    (click)="confirmDeleteProduct(prod.id)"
                                    class="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    type="button"
                                    (click)="confirmDeleteProductId.set(null)"
                                    class="px-2.5 py-1.5 rounded-lg bg-[#E9DFD2] text-[#241B14] text-[11px] font-semibold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              } @else {
                                <div class="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    (click)="openEditProductModal(prod)"
                                    class="p-2 rounded-lg text-[#4B3928] hover:bg-[#E9DFD2]/60 transition-colors cursor-pointer"
                                    [attr.aria-label]="'Edit ' + prod.name"
                                  >
                                    <mat-icon class="text-lg">edit</mat-icon>
                                  </button>
                                  <button
                                    type="button"
                                    (click)="confirmDeleteProductId.set(prod.id)"
                                    class="p-2 rounded-lg text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                    [attr.aria-label]="'Delete ' + prod.name"
                                  >
                                    <mat-icon class="text-lg">delete_outline</mat-icon>
                                  </button>
                                </div>
                              }
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              }

              <!-- ==================== ORDERS TAB ==================== -->
              @if (activeTab() === 'orders') {
                <div class="bg-white rounded-2xl border border-[#E5DACF] p-4 sm:p-6 shadow-xs">
                  <div class="flex items-center justify-between mb-5">
                    <h2 class="font-serif text-xl font-bold text-[#241B14]">
                      Customer Orders ({{ admin.orders().length }})
                    </h2>
                  </div>

                  @if (admin.orders().length === 0) {
                    <div class="py-16 text-center text-[#806345]">
                      <mat-icon class="text-5xl opacity-35 mb-2">local_shipping</mat-icon>
                      <p class="font-serif text-lg font-bold text-[#241B14]">No orders yet</p>
                      <p class="text-xs mt-1">When customers complete checkout on the storefront, their orders will appear right here.</p>
                    </div>
                  } @else {
                    <div class="space-y-4">
                      @for (order of admin.orders(); track order.orderId) {
                        <div class="rounded-2xl border border-[#E5DACF] bg-[#F7F3ED]/50 p-4 sm:p-5 space-y-4">
                          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5DACF]">
                            <div>
                              <div class="flex items-center gap-2 flex-wrap">
                                <span class="font-mono text-sm font-bold text-[#241B14]">{{ order.orderId }}</span>
                                <span class="text-xs text-[#806345]">· {{ order.date }}</span>
                                <span class="text-[11px] uppercase font-semibold px-2 py-0.5 rounded bg-white border border-[#E5DACF] text-[#4B3928]">
                                  {{ order.customer.paymentMethod }}
                                </span>
                              </div>
                              <p class="text-xs text-[#4B3928] mt-1">
                                <strong>{{ order.customer.fullName }}</strong> · {{ order.customer.email }} · {{ order.customer.phone }}
                              </p>
                              <p class="text-[11px] text-[#806345]">
                                {{ order.customer.address }}, {{ order.customer.city }}, {{ order.customer.postalCode }}, {{ order.customer.country }}
                              </p>
                            </div>

                            <div class="flex items-center gap-2 shrink-0">
                              <select
                                [value]="order.status"
                                (change)="onChangeOrderStatus(order, $any($event.target).value)"
                                class="px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer focus:outline-none focus:border-[#4B3928]"
                                [class]="statusBadgeClass(order.status)"
                              >
                                @for (status of orderStatuses; track status) {
                                  <option [value]="status">{{ status }}</option>
                                }
                              </select>
                              @if (confirmDeleteOrderId() === order.orderId) {
                                <button
                                  type="button"
                                  (click)="onDeleteOrder(order.orderId)"
                                  class="px-2.5 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  (click)="confirmDeleteOrderId.set(null)"
                                  class="px-2.5 py-2 rounded-xl bg-[#E9DFD2] text-[#241B14] text-xs font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              } @else {
                                <button
                                  type="button"
                                  (click)="confirmDeleteOrderId.set(order.orderId)"
                                  class="p-2 rounded-xl text-red-600 hover:bg-red-50 cursor-pointer"
                                  aria-label="Delete order"
                                >
                                  <mat-icon class="text-lg">delete_outline</mat-icon>
                                </button>
                              }
                            </div>
                          </div>

                          <div class="space-y-2">
                            @for (item of order.items; track item.productId + '-' + item.selectedSize + '-' + item.selectedColor) {
                              <div class="flex items-center justify-between gap-3 text-xs">
                                <div class="flex items-center gap-3 min-w-0">
                                  <img
                                    [src]="item.image"
                                    [alt]="item.name"
                                    referrerpolicy="no-referrer"
                                    class="w-10 h-10 rounded-lg object-cover border border-[#E5DACF] bg-white shrink-0"
                                  />
                                  <div class="min-w-0">
                                    <p class="font-semibold text-[#241B14] truncate">{{ item.name }}</p>
                                    <p class="text-[11px] text-[#806345]">
                                      Size US {{ item.selectedSize }} · {{ item.selectedColor }} · Qty {{ item.quantity }}
                                    </p>
                                  </div>
                                </div>
                                <span class="font-semibold text-[#241B14] tabular-nums shrink-0">
                                  \${{ (item.price * item.quantity).toFixed(2) }}
                                </span>
                              </div>
                            }
                          </div>

                          <div class="pt-3 border-t border-[#E5DACF] flex items-center justify-between text-xs sm:text-sm">
                            <span class="text-[#806345]">
                              Subtotal \${{ order.subtotal.toFixed(2) }} · Shipping {{ order.shipping === 0 ? 'FREE' : ('$' + order.shipping.toFixed(2)) }}
                            </span>
                            <span class="font-serif font-bold text-base text-[#241B14] tabular-nums">
                              Total \${{ order.total.toFixed(2) }}
                            </span>
                          </div>
                        </div>
                      }
                    </div>
                  }
                </div>
              }

              <!-- ==================== SUBSCRIBERS TAB ==================== -->
              @if (activeTab() === 'subscribers') {
                <div class="bg-white rounded-2xl border border-[#E5DACF] p-4 sm:p-6 shadow-xs">
                  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                    <div>
                      <h2 class="font-serif text-xl font-bold text-[#241B14]">
                        Newsletter Subscribers ({{ admin.subscribers().length }})
                      </h2>
                      <p class="text-xs text-[#806345]">Emails collected through the Stay In The Loop dispatch box.</p>
                    </div>
                    @if (admin.subscribers().length > 0) {
                      <button
                        type="button"
                        (click)="copyAllSubscribers()"
                        class="px-4 py-2 rounded-xl bg-[#E9DFD2] hover:bg-[#DDD0C0] text-[#241B14] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <mat-icon class="text-sm">content_copy</mat-icon>
                        <span>Copy All Emails</span>
                      </button>
                    }
                  </div>

                  @if (admin.subscribers().length === 0) {
                    <div class="py-16 text-center text-[#806345]">
                      <mat-icon class="text-5xl opacity-35 mb-2">mark_email_read</mat-icon>
                      <p class="font-serif text-lg font-bold text-[#241B14]">No subscribers yet</p>
                      <p class="text-xs mt-1">New newsletter sign-ups from the website footer banner will show up here.</p>
                    </div>
                  } @else {
                    <div class="overflow-x-auto">
                      <table class="w-full text-left text-xs sm:text-sm">
                        <thead class="text-[11px] uppercase tracking-wider text-[#806345] border-b border-[#E5DACF]">
                          <tr>
                            <th class="pb-3 pr-4 font-semibold">Email Address</th>
                            <th class="pb-3 pr-4 font-semibold">Subscribed On</th>
                            <th class="pb-3 text-right font-semibold">Remove</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-[#E5DACF]/60">
                          @for (sub of admin.subscribers(); track sub.email) {
                            <tr>
                              <td class="py-3 pr-4 font-medium text-[#241B14]">{{ sub.email }}</td>
                              <td class="py-3 pr-4 text-[#806345] tabular-nums">{{ formatDate(sub.subscribedAt) }}</td>
                              <td class="py-3 text-right">
                                <button
                                  type="button"
                                  (click)="onDeleteSubscriber(sub.email)"
                                  class="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                                  [attr.aria-label]="'Remove ' + sub.email"
                                >
                                  <mat-icon class="text-lg">delete_outline</mat-icon>
                                </button>
                              </td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  }
                </div>
              }

              <!-- ==================== SETTINGS TAB ==================== -->
              @if (activeTab() === 'settings') {
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div class="bg-white rounded-2xl border border-[#E5DACF] p-5 sm:p-6 shadow-xs space-y-4">
                    <h2 class="font-serif text-xl font-bold text-[#241B14]">Access & Security</h2>
                    <div class="space-y-3 text-xs sm:text-sm">
                      <div class="flex items-center justify-between p-3.5 rounded-xl bg-[#F7F3ED] border border-[#E5DACF]">
                        <span class="text-[#806345]">Admin Email</span>
                        <span class="font-semibold text-[#241B14]">{{ admin.adminEmail() }}</span>
                      </div>
                      <div class="flex items-center justify-between p-3.5 rounded-xl bg-[#F7F3ED] border border-[#E5DACF]">
                        <span class="text-[#806345]">Hidden Admin Path</span>
                        <span class="font-mono font-semibold text-[#4B3928]">/admin</span>
                      </div>
                      <div class="flex items-center justify-between p-3.5 rounded-xl bg-[#F7F3ED] border border-[#E5DACF]">
                        <span class="text-[#806345]">Credential Source</span>
                        <span class="font-semibold text-[#241B14]">
                          {{ admin.authSource() === 'env' ? 'Environment Secrets' : 'First-Run Server Hash' }}
                        </span>
                      </div>
                    </div>

                    <div class="p-4 rounded-xl bg-[#E9DFD2]/40 border border-[#E5DACF] text-xs text-[#4B3928] leading-relaxed">
                      For permanent credentials across server restarts, configure <strong class="font-mono">ADMIN_EMAIL</strong> and <strong class="font-mono">ADMIN_PASSWORD</strong> in <strong>Settings → Secrets</strong>. Environment secrets always override claimed fallback credentials.
                    </div>
                  </div>

                  <div class="bg-white rounded-2xl border border-[#E5DACF] p-5 sm:p-6 shadow-xs">
                    <h2 class="font-serif text-xl font-bold text-[#241B14] mb-4">Change Admin Password</h2>
                    @if (admin.authSource() === 'env') {
                      <p class="text-xs text-[#806345] leading-relaxed">
                        Your credentials are currently managed by environment variables (<span class="font-mono">ADMIN_EMAIL</span> / <span class="font-mono">ADMIN_PASSWORD</span>). Update them directly inside AI Studio <strong>Settings → Secrets</strong>.
                      </p>
                    } @else {
                      <form [formGroup]="passwordForm" (ngSubmit)="onChangePassword()" class="space-y-4">
                        <div>
                          <label for="cur-pw" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1.5">
                            Current Password
                          </label>
                          <input
                            id="cur-pw"
                            type="password"
                            formControlName="currentPassword"
                            autocomplete="current-password"
                            class="w-full px-3.5 py-2.5 bg-[#F7F3ED]/60 border border-[#E5DACF] rounded-xl text-sm text-[#241B14] focus:outline-none focus:border-[#4B3928]"
                          />
                        </div>
                        <div>
                          <label for="new-pw" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1.5">
                            New Password (min 8 chars)
                          </label>
                          <input
                            id="new-pw"
                            type="password"
                            formControlName="newPassword"
                            autocomplete="new-password"
                            class="w-full px-3.5 py-2.5 bg-[#F7F3ED]/60 border border-[#E5DACF] rounded-xl text-sm text-[#241B14] focus:outline-none focus:border-[#4B3928]"
                          />
                        </div>
                        <button
                          type="submit"
                          [disabled]="passwordForm.invalid"
                          class="px-6 py-3 bg-[#4B3928] hover:bg-[#382B1E] disabled:opacity-60 text-white text-xs font-semibold uppercase tracking-wider rounded-xl cursor-pointer"
                        >
                          Update Password
                        </button>
                      </form>
                    }
                  </div>
                </div>
              }
            </main>
          </div>
        </div>

        <!-- ================================================================ -->
        <!-- ADD / EDIT PRODUCT MODAL                                         -->
        <!-- ================================================================ -->
        @if (isProductModalOpen()) {
          <div class="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true">
            <button
              type="button"
              aria-label="Close product editor backdrop"
              class="fixed inset-0 bg-black/60 backdrop-blur-xs w-full h-full cursor-default"
              (click)="closeProductModal()"
            ></button>

            <div class="flex min-h-full items-center justify-center p-2 sm:p-6">
              <div class="relative w-full max-w-2xl bg-[#F7F3ED] rounded-2xl sm:rounded-3xl shadow-2xl border border-[#E5DACF] overflow-hidden text-left">
                <div class="px-5 py-4 bg-white border-b border-[#E5DACF] flex items-center justify-between">
                  <h3 class="font-serif text-xl font-bold text-[#241B14]">
                    {{ editingProductId() ? 'Edit Sneaker' : 'Add New Sneaker' }}
                  </h3>
                  <button
                    type="button"
                    (click)="closeProductModal()"
                    class="p-1.5 rounded-full hover:bg-[#F7F3ED] text-[#806345] cursor-pointer"
                    aria-label="Close editor"
                  >
                    <mat-icon>close</mat-icon>
                  </button>
                </div>

                <form [formGroup]="productForm" (ngSubmit)="onSaveProduct()" class="p-5 sm:p-6 max-h-[80vh] overflow-y-auto space-y-4">
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div class="sm:col-span-2">
                      <label for="prod-name" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1">
                        Sneaker Name *
                      </label>
                      <input
                        id="prod-name"
                        type="text"
                        formControlName="name"
                        placeholder="e.g. Alpine Runner"
                        class="w-full px-3.5 py-2.5 bg-white border border-[#E5DACF] rounded-xl text-sm focus:outline-none focus:border-[#4B3928]"
                      />
                    </div>

                    <div>
                      <label for="prod-price" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1">
                        Price ($) *
                      </label>
                      <input
                        id="prod-price"
                        type="number"
                        step="0.01"
                        formControlName="price"
                        class="w-full px-3.5 py-2.5 bg-white border border-[#E5DACF] rounded-xl text-sm focus:outline-none focus:border-[#4B3928]"
                      />
                    </div>

                    <div>
                      <label for="prod-orig-price" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1">
                        Original Price (Optional)
                      </label>
                      <input
                        id="prod-orig-price"
                        type="number"
                        step="0.01"
                        formControlName="originalPrice"
                        placeholder="For strikethrough discount"
                        class="w-full px-3.5 py-2.5 bg-white border border-[#E5DACF] rounded-xl text-sm focus:outline-none focus:border-[#4B3928]"
                      />
                    </div>

                    <div>
                      <label for="prod-category" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1">
                        Category *
                      </label>
                      <select
                        id="prod-category"
                        formControlName="category"
                        class="w-full px-3.5 py-2.5 bg-white border border-[#E5DACF] rounded-xl text-sm focus:outline-none focus:border-[#4B3928]"
                      >
                        @for (cat of categories; track cat) {
                          <option [value]="cat">{{ cat }}</option>
                        }
                      </select>
                    </div>

                    <div>
                      <label for="prod-badge" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1">
                        Category Badge
                      </label>
                      <input
                        id="prod-badge"
                        type="text"
                        formControlName="categoryBadge"
                        placeholder="e.g. Men's Sneakers"
                        class="w-full px-3.5 py-2.5 bg-white border border-[#E5DACF] rounded-xl text-sm focus:outline-none focus:border-[#4B3928]"
                      />
                    </div>

                    <div class="sm:col-span-2">
                      <label for="prod-image" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1">
                        Image URL *
                      </label>
                      <input
                        id="prod-image"
                        type="text"
                        formControlName="image"
                        placeholder="/images/... or https://..."
                        class="w-full px-3.5 py-2.5 bg-white border border-[#E5DACF] rounded-xl text-sm focus:outline-none focus:border-[#4B3928]"
                      />
                      <div class="flex flex-wrap gap-1.5 mt-2">
                        @for (preset of localImages; track preset.url) {
                          <button
                            type="button"
                            (click)="productForm.controls.image.setValue(preset.url)"
                            class="text-[10px] font-medium px-2 py-1 rounded-lg bg-[#E9DFD2]/60 hover:bg-[#4B3928] hover:text-white text-[#4B3928] transition-colors cursor-pointer"
                          >
                            {{ preset.label }}
                          </button>
                        }
                      </div>
                    </div>

                    <div class="sm:col-span-2">
                      <label for="prod-short" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1">
                        Short Description *
                      </label>
                      <input
                        id="prod-short"
                        type="text"
                        formControlName="shortDescription"
                        class="w-full px-3.5 py-2.5 bg-white border border-[#E5DACF] rounded-xl text-sm focus:outline-none focus:border-[#4B3928]"
                      />
                    </div>

                    <div class="sm:col-span-2">
                      <label for="prod-desc" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1">
                        Full Description
                      </label>
                      <textarea
                        id="prod-desc"
                        rows="3"
                        formControlName="description"
                        class="w-full px-3.5 py-2.5 bg-white border border-[#E5DACF] rounded-xl text-sm focus:outline-none focus:border-[#4B3928]"
                      ></textarea>
                    </div>

                    <div>
                      <label for="prod-materials" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1">
                        Materials
                      </label>
                      <input
                        id="prod-materials"
                        type="text"
                        formControlName="materials"
                        class="w-full px-3.5 py-2.5 bg-white border border-[#E5DACF] rounded-xl text-sm focus:outline-none focus:border-[#4B3928]"
                      />
                    </div>

                    <div>
                      <label for="prod-cushioning" class="block text-xs font-semibold uppercase tracking-wider text-[#241B14] mb-1">
                        Cushioning
                      </label>
                      <input
                        id="prod-cushioning"
                        type="text"
                        formControlName="cushioning"
                        class="w-full px-3.5 py-2.5 bg-white border border-[#E5DACF] rounded-xl text-sm focus:outline-none focus:border-[#4B3928]"
                      />
                    </div>

                    <div class="sm:col-span-2 flex flex-wrap items-center gap-6 pt-1">
                      <label class="inline-flex items-center gap-2 text-xs font-semibold text-[#241B14] cursor-pointer">
                        <input type="checkbox" formControlName="isNew" class="accent-[#4B3928] w-4 h-4" />
                        <span>Mark as New Arrival</span>
                      </label>
                      <label class="inline-flex items-center gap-2 text-xs font-semibold text-[#241B14] cursor-pointer">
                        <input type="checkbox" formControlName="isBestSeller" class="accent-[#4B3928] w-4 h-4" />
                        <span>Mark as Best Seller</span>
                      </label>
                    </div>
                  </div>

                  <div class="pt-4 border-t border-[#E5DACF] flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      (click)="closeProductModal()"
                      class="px-5 py-2.5 rounded-xl bg-[#E9DFD2] hover:bg-[#DDD0C0] text-[#241B14] text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      [disabled]="productForm.invalid || isSavingProduct()"
                      class="px-6 py-2.5 rounded-xl bg-[#4B3928] hover:bg-[#382B1E] disabled:opacity-60 text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                      {{ isSavingProduct() ? 'Saving…' : (editingProductId() ? 'Save Changes' : 'Create Sneaker') }}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        }
      }
    </div>
  `,
})
export class AdminPanelComponent implements OnInit {
  readonly admin = inject(AdminService);

  readonly navItems: { id: AdminTab; label: string; icon: string }[] = [
    { id: 'overview', label: 'Overview', icon: 'dashboard' },
    { id: 'products', label: 'Products', icon: 'inventory_2' },
    { id: 'orders', label: 'Orders', icon: 'receipt_long' },
    { id: 'subscribers', label: 'Subscribers', icon: 'mail_outline' },
    { id: 'settings', label: 'Security', icon: 'admin_panel_settings' },
  ];

  readonly categories: Product['category'][] = [
    'Men',
    'Women',
    'Kids',
    'Running',
    'Lifestyle',
    'New Arrivals',
  ];

  readonly orderStatuses: OrderStatus[] = [
    'Pending',
    'Processing',
    'Shipped',
    'Delivered',
    'Cancelled',
  ];

  readonly localImages = LOCAL_IMAGES;

  readonly activeTab = signal<AdminTab>('overview');
  readonly showPassword = signal<boolean>(false);
  readonly setupMismatchError = signal<string>('');
  readonly feedbackMessage = signal<string>('');
  readonly feedbackType = signal<'success' | 'error'>('success');

  readonly productSearch = signal<string>('');
  readonly productCategoryFilter = signal<string>('All');
  readonly isProductModalOpen = signal<boolean>(false);
  readonly editingProductId = signal<string | null>(null);
  readonly isSavingProduct = signal<boolean>(false);
  readonly confirmDeleteProductId = signal<string | null>(null);
  readonly confirmDeleteOrderId = signal<string | null>(null);

  readonly activeTabTitle = computed(() => {
    const tab = this.activeTab();
    return this.navItems.find((i) => i.id === tab)?.label ?? 'Dashboard';
  });

  readonly filteredAdminProducts = computed(() => {
    const q = this.productSearch().trim().toLowerCase();
    const cat = this.productCategoryFilter();
    return this.admin.products().filter((p) => {
      const matchesCat = cat === 'All' || p.category === cat;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.categoryBadge.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  });

  readonly loginForm = new FormGroup({
    email: new FormControl('', [Validators.required, Validators.email]),
    password: new FormControl('', [Validators.required]),
  });

  readonly setupForm = new FormGroup({
    email: new FormControl('', [Validators.required, Validators.email]),
    password: new FormControl('', [Validators.required, Validators.minLength(8)]),
    confirmPassword: new FormControl('', [Validators.required]),
  });

  readonly passwordForm = new FormGroup({
    currentPassword: new FormControl('', [Validators.required]),
    newPassword: new FormControl('', [Validators.required, Validators.minLength(8)]),
  });

  readonly productForm = new FormGroup({
    name: new FormControl('', [Validators.required]),
    price: new FormControl<number>(129.99, [Validators.required, Validators.min(1)]),
    originalPrice: new FormControl<number | null>(null),
    category: new FormControl<Product['category']>('Men', [Validators.required]),
    categoryBadge: new FormControl("Men's Sneakers"),
    image: new FormControl('/images/product_aero_runner_1790699507913.jpg', [Validators.required]),
    shortDescription: new FormControl('', [Validators.required]),
    description: new FormControl(''),
    materials: new FormControl('Full-grain leather and breathable engineered mesh'),
    cushioning: new FormControl('CloudForm™ dual-density EVA midsole'),
    isNew: new FormControl(false),
    isBestSeller: new FormControl(false),
  });

  ngOnInit(): void {
    void this.admin.checkStatus();
  }

  private notify(message: string, type: 'success' | 'error' = 'success'): void {
    this.feedbackType.set(type);
    this.feedbackMessage.set(message);
  }

  async onSetupSubmit(): Promise<void> {
    this.setupMismatchError.set('');
    if (this.setupForm.invalid) {
      this.setupForm.markAllAsTouched();
      return;
    }
    const { email, password, confirmPassword } = this.setupForm.value;
    if (password !== confirmPassword) {
      this.setupMismatchError.set('Passwords do not match.');
      return;
    }
    try {
      await this.admin.setupAdmin((email ?? '').trim(), password ?? '');
      this.setupForm.reset();
      this.notify('Admin access activated and secured on server.');
    } catch {
      // error shown inline by admin.errorMessage()
    }
  }

  async onLoginSubmit(): Promise<void> {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }
    const { email, password } = this.loginForm.value;
    try {
      await this.admin.login((email ?? '').trim(), password ?? '');
      this.loginForm.reset();
      this.notify('Welcome back to SOLECRAFT Admin Atelier.');
    } catch {
      // error shown inline by admin.errorMessage()
    }
  }

  async onLogout(): Promise<void> {
    await this.admin.logout();
    this.feedbackMessage.set('');
    this.activeTab.set('overview');
  }

  async onRefresh(): Promise<void> {
    await this.admin.refreshAll();
    this.notify('Dashboard synced with live server data.');
  }

  categoryPercent(count: number): number {
    const total = this.admin.overview()?.totalProducts ?? 1;
    if (total <= 0) return 0;
    return Math.round((count / total) * 100);
  }

  statusBadgeClass(status: OrderStatus): string {
    switch (status) {
      case 'Pending':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'Processing':
        return 'bg-sky-50 text-sky-800 border-sky-200';
      case 'Shipped':
        return 'bg-indigo-50 text-indigo-800 border-indigo-200';
      case 'Delivered':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'Cancelled':
        return 'bg-red-50 text-red-700 border-red-200';
    }
  }

  openCreateProductModal(): void {
    this.editingProductId.set(null);
    this.productForm.reset({
      name: '',
      price: 129.99,
      originalPrice: null,
      category: 'Men',
      categoryBadge: "Men's Sneakers",
      image: '/images/product_aero_runner_1790699507913.jpg',
      shortDescription: '',
      description: '',
      materials: 'Full-grain leather and breathable engineered mesh',
      cushioning: 'CloudForm™ dual-density EVA midsole',
      isNew: true,
      isBestSeller: false,
    });
    this.isProductModalOpen.set(true);
  }

  openEditProductModal(prod: Product): void {
    this.editingProductId.set(prod.id);
    this.productForm.reset({
      name: prod.name,
      price: prod.price,
      originalPrice: prod.originalPrice ?? null,
      category: prod.category,
      categoryBadge: prod.categoryBadge,
      image: prod.image,
      shortDescription: prod.shortDescription,
      description: prod.description,
      materials: prod.materials,
      cushioning: prod.cushioning,
      isNew: Boolean(prod.isNew),
      isBestSeller: Boolean(prod.isBestSeller),
    });
    this.isProductModalOpen.set(true);
  }

  closeProductModal(): void {
    this.isProductModalOpen.set(false);
    this.editingProductId.set(null);
  }

  async onSaveProduct(): Promise<void> {
    if (this.productForm.invalid) {
      this.productForm.markAllAsTouched();
      return;
    }
    this.isSavingProduct.set(true);
    try {
      const val = this.productForm.value;
      const existingId = this.editingProductId();
      const existing = existingId
        ? this.admin.products().find((p) => p.id === existingId)
        : undefined;

      const payload: Partial<Product> = {
        name: (val.name ?? '').trim(),
        price: Number(val.price),
        originalPrice: val.originalPrice ? Number(val.originalPrice) : undefined,
        category: val.category ?? 'Men',
        categoryBadge: (val.categoryBadge ?? '').trim(),
        image: (val.image ?? '').trim(),
        gallery: existing?.gallery?.length
          ? [String(val.image ?? '').trim(), ...existing.gallery.filter((g) => g !== val.image)]
          : [String(val.image ?? '').trim()],
        shortDescription: (val.shortDescription ?? '').trim(),
        description: (val.description ?? '').trim() || (val.shortDescription ?? '').trim(),
        materials: (val.materials ?? '').trim(),
        cushioning: (val.cushioning ?? '').trim(),
        isNew: Boolean(val.isNew),
        isBestSeller: Boolean(val.isBestSeller),
        colors: existing?.colors ?? [
          { name: 'Mocha Espresso', hex: '#4B3928' },
          { name: 'Warm Sand', hex: '#E9DFD2' },
        ],
        sizes: existing?.sizes ?? [6, 7, 8, 9, 10, 11, 12],
        rating: existing?.rating ?? 4.9,
        reviewCount: existing?.reviewCount ?? 1,
      };

      if (existingId) {
        await this.admin.updateProduct(existingId, payload);
        this.notify(`Updated "${payload.name}" on the live storefront.`);
      } else {
        await this.admin.createProduct(payload);
        this.notify(`Added "${payload.name}" to the live storefront.`);
      }
      this.closeProductModal();
    } catch (err) {
      this.notify(err instanceof Error ? err.message : 'Could not save product.', 'error');
    } finally {
      this.isSavingProduct.set(false);
    }
  }

  async confirmDeleteProduct(id: string): Promise<void> {
    try {
      await this.admin.deleteProduct(id);
      this.confirmDeleteProductId.set(null);
      this.notify('Sneaker removed from catalog.');
    } catch (err) {
      this.notify(err instanceof Error ? err.message : 'Could not delete product.', 'error');
    }
  }

  async onChangeOrderStatus(order: AdminOrderRecord, status: OrderStatus): Promise<void> {
    try {
      await this.admin.updateOrderStatus(order.orderId, status);
      this.notify(`Order ${order.orderId} updated to ${status}.`);
    } catch (err) {
      this.notify(err instanceof Error ? err.message : 'Could not update order status.', 'error');
    }
  }

  async onDeleteOrder(orderId: string): Promise<void> {
    try {
      await this.admin.deleteOrder(orderId);
      this.confirmDeleteOrderId.set(null);
      this.notify(`Order ${orderId} deleted.`);
    } catch (err) {
      this.notify(err instanceof Error ? err.message : 'Could not delete order.', 'error');
    }
  }

  async onDeleteSubscriber(email: string): Promise<void> {
    try {
      await this.admin.deleteSubscriber(email);
      this.notify(`Removed ${email} from subscriber list.`);
    } catch (err) {
      this.notify(err instanceof Error ? err.message : 'Could not remove subscriber.', 'error');
    }
  }

  async copyAllSubscribers(): Promise<void> {
    const emails = this.admin.subscribers().map((s) => s.email).join(', ');
    if (!emails || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(emails);
      this.notify('Copied all subscriber emails to clipboard.');
    } catch {
      this.notify('Could not copy emails.', 'error');
    }
  }

  async onChangePassword(): Promise<void> {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const { currentPassword, newPassword } = this.passwordForm.value;
    try {
      await this.admin.changePassword(currentPassword ?? '', newPassword ?? '');
      this.passwordForm.reset();
      this.notify('Admin password updated successfully.');
    } catch (err) {
      this.notify(err instanceof Error ? err.message : 'Could not update password.', 'error');
    }
  }

  formatDate(iso: string): string {
    try {
      return new Date(iso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return iso;
    }
  }
}
