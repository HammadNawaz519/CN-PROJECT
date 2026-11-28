// Client-side domain types for SHOPY Frontend
export interface HeroImageEntry {
  url: string;
  alt?: string;
  order?: number;
}

export interface HomepageConfig {
  id?: string;
  headline?: string;
  subheadline?: string;
  ctaText?: string;
  ctaHref?: string;
  editorialQuote?: string;
  collectionsTitle?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroImage?: string;
  heroCtaText?: string;
  heroCtaLink?: string;
  featuredTitle?: string;
  featuredSubtitle?: string;
  editorialTag?: string;
  editorialTitle?: string;
  editorialImage1?: string;
  editorialImage2?: string;
  newsletterTitle?: string;
  newsletterSubtitle?: string;
  heroTextColor?: string;
  heroImageFit?: "cover" | "contain" | "fill";
  heroImagePosition?: string;
  heroMobileImage?: string;
  heroCollectionLabel?: string;
  heroHeadlineLine1?: string;
  heroHeadlineLine2?: string;
  heroDescription?: string;
  heroPrimaryBtnText?: string;
  heroPrimaryBtnLink?: string;
  heroSecondaryBtnText?: string;
  heroSecondaryBtnLink?: string;
  heroImages?: HeroImageEntry[];
  heroDefaultImage?: number;
  heroShowButtons?: boolean;
  heroShowCarousel?: boolean;
  heroShowCounter?: boolean;
  updatedAt?: string;
}

export interface LandingPage {
  id: string;
  slug: string;
  name: string;
  body: string;
  orderIndex: number;
  isActive: boolean;
  assignedCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface NavigationItem {
  id: string;
  name: string;
  href: string;
  order: number;
}

export interface ProductReview {
  id: string;
  productId: string;
  productName: string;
  userId?: string;
  orderId?: string;
  orderItemId?: string;
  customerName: string;
  customerEmail: string;
  rating: number;
  comment: string;
  status: "approved" | "pending" | "rejected";
  verifiedPurchase: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ProductRatingSummary {
  averageRating: number;
  reviewCount: number;
  totalReviews?: number;
  distribution: {
    5: number;
    4: number;
    3: number;
    2: number;
    1: number;
  };
}

export interface StoreSettings {
  storeName: string;
  supportEmail: string;
  currency: string;
  currencySymbol: string;
  freeShippingThreshold: number;
  flatShippingRate: number;
  codEnabled: boolean;
  bankTransferEnabled: boolean;
  whatsappSupportNumber: string;
}
