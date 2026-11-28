import { Router, Request, Response } from "express";
import { query } from "../db/client";

const router = Router();

/**
 * GET /api/v1/settings
 */
router.get("/settings", async (_req: Request, res: Response): Promise<void> => {
  const result = await query(
    "SELECT id, store_name, support_email, currency, currency_symbol, free_shipping_threshold, flat_shipping_rate, cod_enabled, bank_transfer_enabled, whatsapp_support_number FROM store_settings LIMIT 1"
  );

  const settings = result.rows[0] || {
    store_name: "SHOPY Atelier",
    support_email: "concierge@shopy.pk",
    currency: "PKR",
    currency_symbol: "Rs.",
    free_shipping_threshold: 5000,
    flat_shipping_rate: 250,
    cod_enabled: true,
    bank_transfer_enabled: true,
    whatsapp_support_number: "+92 300 1234567",
  };

  res.status(200).json({ success: true, settings });
});

/**
 * GET /api/v1/navigation
 */
router.get("/navigation", async (_req: Request, res: Response): Promise<void> => {
  res.status(200).json({
    success: true,
    navigation: [
      { id: "nav_1", name: "Shop All", href: "/products", order: 1 },
      { id: "nav_2", name: "Men", href: "/collections/men", order: 2 },
      { id: "nav_3", name: "Women", href: "/collections/women", order: 3 },
      { id: "nav_4", name: "Accessories", href: "/collections/accessories", order: 4 },
      { id: "nav_5", name: "Contact", href: "/contact", order: 5 },
    ],
  });
});

/**
 * GET /api/v1/homepage
 */
router.get("/homepage", async (_req: Request, res: Response): Promise<void> => {
  const cats = await query("SELECT id, slug, name, tagline, image FROM categories WHERE featured = true");
  const prods = await query("SELECT id, name, slug, price, original_price, images, tag, category_label FROM products WHERE featured = true LIMIT 8");

  res.status(200).json({
    success: true,
    hero: {
      headline: "Artisanal Elegance. Modern Tailoring.",
      subheadline: "Handcrafted cashmere, structured silhouettes, and bespoke outerwear.",
      ctaText: "Explore Collection",
      ctaHref: "/products",
    },
    featuredCategories: cats.rows,
    featuredProducts: prods.rows,
  });
});

export default router;
