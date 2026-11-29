// Client-side adapter for components previously importing from @/lib/db/store
export * from "./types";
import {
  getCategories,
  getProducts,
  getProduct,
  getStoreSettings,
  getNavigation,
  getHomepage,
  getLandingPages,
  getLandingPage,
  getProductReviews,
} from "../client/api";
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

export async function getCachedProductRatingSummary(productId: string): Promise<any> {
  const data = await getProductReviews(productId);
  return data.summary;
}

export async function getCachedHomepageConfig() {
  const data = await getHomepage();
  const config = data.config || {};
  return {
    ...config,
    headline: config.heroTitle,
    subheadline: config.heroSubtitle,
    image: config.heroImage,
    ctaText: config.heroCtaText,
    ctaHref: config.heroCtaLink,
  };
}

export async function getCachedLandingPages(activeOnly: boolean = true) {
  return getLandingPages(activeOnly);
}

export async function getCachedCategoryBySlug(slug: string) {
  const cats = await getCachedCategories();
  return (cats as any[]).find((c) => c.slug === slug) || null;
}

export async function getCachedLandingPageBySlug(slug: string): Promise<any> {
  try {
    return await getLandingPage(slug);
  } catch {
    return null;
  }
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
  getReviews: async (opts: any = {}) => {
    if (!opts.productId) return [];
    const data = await getProductReviews(opts.productId, opts.limit || 20);
    return data.reviews || [];
  },
};
