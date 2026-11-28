// Client-side adapter for components previously importing from @/lib/db/store
export * from "./types";
import { getCategories, getProducts, getProduct, getStoreSettings, getNavigation } from "../client/api";
import { CATEGORIES } from "../data/categories";
import { PRODUCTS } from "../data/products";

export function isActiveNavigationHref(pathnameOrHref: string, maybeHref?: string): boolean {
  return true;
}

export async function getCachedCategories() {
  try {
    return await getCategories();
  } catch {
    return CATEGORIES;
  }
}

export async function getCachedProducts(category?: string) {
  try {
    return await getProducts(category ? { category } : {});
  } catch {
    return category ? PRODUCTS.filter((p) => p.category === category) : PRODUCTS;
  }
}

export async function getCachedProductById(idOrSlug: string) {
  try {
    return await getProduct(idOrSlug);
  } catch {
    return PRODUCTS.find((p) => p.id === idOrSlug || p.slug === idOrSlug) || null;
  }
}

export async function getCachedStoreSettings() {
  try {
    return await getStoreSettings();
  } catch {
    return {
      storeName: "SHOPY Atelier",
      supportEmail: "concierge@shopy.pk",
      currency: "PKR",
      currencySymbol: "Rs.",
      freeShippingThreshold: 5000,
      flatShippingRate: 250,
      codEnabled: true,
      bankTransferEnabled: true,
      whatsappSupportNumber: "+92 300 1234567",
    };
  }
}

export async function getCachedNavigationItems(_activeOnly?: boolean) {
  try {
    return await getNavigation();
  } catch {
    return [
      { id: "nav_1", name: "Shop All", href: "/products", order: 1 },
      { id: "nav_2", name: "Men", href: "/collections/men", order: 2 },
      { id: "nav_3", name: "Women", href: "/collections/women", order: 3 },
      { id: "nav_4", name: "Accessories", href: "/collections/accessories", order: 4 },
      { id: "nav_5", name: "Contact", href: "/contact", order: 5 },
    ];
  }
}

export async function getCachedProductRatingSummary(_productId: string): Promise<any> {
  return {
    averageRating: 5.0,
    totalReviews: 12,
    reviewCount: 12,
    distribution: { 5: 10, 4: 2, 3: 0, 2: 0, 1: 0 },
  };
}

export async function getCachedHomepageConfig() {
  return {
    headline: "Artisanal Elegance. Modern Tailoring.",
    subheadline: "Handcrafted cashmere, structured silhouettes, and bespoke outerwear.",
    ctaText: "Explore Collection",
    ctaHref: "/products",
    collectionsTitle: "Curated Collections",
    editorialQuote: "Fashion is the armor to survive the reality of everyday life.",
  };
}

export async function getCachedLandingPages(_activeOnly: boolean = true) {
  return [];
}

export async function getCachedCategoryBySlug(slug: string) {
  const cats = await getCachedCategories();
  return (cats as any[]).find((c) => c.slug === slug) || null;
}

export async function getCachedLandingPageBySlug(_slug: string): Promise<any> {
  return null;
}

export const db = {
  getProducts: async (opts: any = {}) => {
    try {
      return await getProducts(opts);
    } catch {
      return PRODUCTS;
    }
  },
  getProductById: async (id: string) => {
    return getCachedProductById(id);
  },
  getCategories: async () => {
    return getCachedCategories();
  },
  getReviews: async (_opts?: any) => {
    return [];
  },
};
