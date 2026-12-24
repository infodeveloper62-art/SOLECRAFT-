import { ChangeDetectionStrategy, Component } from '@angular/core';
import { HeaderComponent } from './header';
import { HeroComponent } from './hero';
import { CategoryCardsComponent } from './category-cards';
import { ProductCatalogComponent } from './product-catalog';
import { BrandBannerComponent } from './brand-banner';
import { AboutSectionComponent } from './about-section';
import { NewsletterComponent } from './newsletter';
import { FooterComponent } from './footer';
import { CartDrawerComponent } from './cart-drawer';
import { CheckoutModalComponent } from './checkout-modal';
import { ProductModalComponent } from './product-modal';
import { WishlistDrawerComponent } from './wishlist-drawer';
import { ToastComponent } from './toast';
import { InfoModalsComponent } from './info-modals';
import { MobileNavComponent } from './mobile-nav';

@Component({
  selector: 'app-storefront',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HeaderComponent,
    HeroComponent,
    CategoryCardsComponent,
    ProductCatalogComponent,
    BrandBannerComponent,
    AboutSectionComponent,
    NewsletterComponent,
    FooterComponent,
    CartDrawerComponent,
    CheckoutModalComponent,
    ProductModalComponent,
    WishlistDrawerComponent,
    ToastComponent,
    InfoModalsComponent,
    MobileNavComponent,
  ],
  template: `
    <div class="min-h-screen flex flex-col bg-[#F7F3ED] text-[#241B14] selection:bg-[#4B3928] selection:text-[#F7F3ED]">
      <!-- Sticky Header -->
      <app-header />

      <!-- Main Storefront Sections -->
      <main class="flex-1 pb-16 lg:pb-0">
        <!-- Hero Section with Slides & Controls -->
        <app-hero />

        <!-- 3 Large Category Cards (Running, Lifestyle, New Arrivals) -->
        <app-category-cards />

        <!-- Newly Dropped Collections: Search, Filters, Sort & 3-Column Grid -->
        <app-product-catalog />

        <!-- Brand Promotional Banner -->
        <app-brand-banner />

        <!-- About Section: BUILT FOR EVERY STEP -->
        <app-about-section />

        <!-- Newsletter: STAY IN THE LOOP -->
        <app-newsletter />
      </main>

      <!-- Multi-Column Footer -->
      <app-footer />

      <!-- Fixed Mobile Bottom Navigation Bar -->
      <app-mobile-nav />

      <!-- Overlays, Drawers & Modals -->
      <app-cart-drawer />
      <app-checkout-modal />
      <app-product-modal />
      <app-wishlist-drawer />
      <app-info-modals />
      <app-toast />
    </div>
  `,
})
export class StorefrontComponent {}
