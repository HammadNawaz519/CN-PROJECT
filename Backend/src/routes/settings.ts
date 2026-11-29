import { Router, Request, Response } from "express";
import { query } from "../db/client";

const router = Router();

router.get("/settings/whatsapp", async (_req: Request, res: Response): Promise<void> => {
  const result = await query(
    "SELECT whatsapp_support_number FROM store_settings WHERE id = 'primary' LIMIT 1"
  );
  res.status(200).json({
    success: true,
    whatsappSupportNumber: result.rows[0]?.whatsapp_support_number || "",
  });
});

router.get("/settings/payment", async (_req: Request, res: Response): Promise<void> => {
  const result = await query(
    `SELECT cod_enabled AS "codEnabled", bank_transfer_enabled AS "bankTransferEnabled",
            bank_account_holder AS "bankAccountHolder", bank_account_title AS "bankAccountTitle",
            bank_name AS "bankName", bank_account_number AS "bankAccountNumber",
            bank_iban AS "bankIban", bank_raast_id AS "bankRaastId",
            bank_payment_contact AS "bankPaymentContact",
            bank_payment_instructions AS "bankPaymentInstructions"
     FROM store_settings WHERE id = 'primary' LIMIT 1`
  );
  res.status(200).json({ success: true, settings: result.rows[0] || {} });
});

/**
 * GET /api/v1/settings
 */
router.get("/settings", async (_req: Request, res: Response): Promise<void> => {
  const result = await query(
    `SELECT id, store_name AS "storeName", support_email AS "supportEmail",
            currency, currency_symbol AS "currencySymbol",
            free_shipping_threshold AS "freeShippingThreshold",
            flat_shipping_rate AS "flatShippingRate", cod_enabled AS "codEnabled",
            bank_transfer_enabled AS "bankTransferEnabled",
            whatsapp_support_number AS "whatsappSupportNumber"
     FROM store_settings LIMIT 1`
  );

  const settings = result.rows[0] || {
    storeName: "SHOPY Atelier",
    supportEmail: "concierge@shopy.pk",
    currency: "PKR",
    currencySymbol: "Rs.",
    freeShippingThreshold: 5000,
    flatShippingRate: 250,
    codEnabled: true,
    bankTransferEnabled: true,
    whatsappSupportNumber: "",
  };

  res.status(200).json({ success: true, settings });
});

/**
 * GET /api/v1/navigation
 */
router.get("/navigation", async (_req: Request, res: Response): Promise<void> => {
  const result = await query(
    `SELECT id, name, href, order_index AS "orderIndex", is_active AS "isActive",
            category_slug AS "categorySlug"
     FROM navigation_items WHERE is_active = true ORDER BY order_index, name`
  );
  if (result.rows.length > 0) {
    res.status(200).json({ success: true, navigation: result.rows });
    return;
  }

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
  await query("INSERT INTO homepage_config (id) VALUES ('home_default') ON CONFLICT (id) DO NOTHING");
  const configResult = await query("SELECT * FROM homepage_config WHERE id = 'home_default'");
  const config = Object.fromEntries(
    Object.entries(configResult.rows[0] || {}).map(([key, value]) => [
      key.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase()),
      value,
    ])
  );
  const cats = await query("SELECT id, slug, name, tagline, image FROM categories WHERE featured = true");
  const prods = await query(
    `SELECT id, name, slug, price, original_price AS "originalPrice", images, tag,
            category_label AS "categoryLabel"
     FROM products WHERE featured = true LIMIT 8`
  );

  res.status(200).json({
    success: true,
    hero: {
      headline: config.heroTitle,
      subheadline: config.heroSubtitle,
      image: config.heroImage,
      ctaText: config.heroCtaText,
      ctaHref: config.heroCtaLink,
    },
    config,
    featuredCategories: cats.rows,
    featuredProducts: prods.rows,
  });
});

router.get("/pages", async (req: Request, res: Response): Promise<void> => {
  const activeOnly = req.query.active !== "false";
  const result = await query(
    `SELECT id, slug, name, body, order_index AS "orderIndex",
            is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"
     FROM landing_pages ${activeOnly ? "WHERE is_active = true" : ""}
     ORDER BY order_index, name`
  );
  res.status(200).json({ success: true, pages: result.rows });
});

router.get("/pages/:slug", async (req: Request, res: Response): Promise<void> => {
  const result = await query(
    `SELECT id, slug, name, body, order_index AS "orderIndex",
            is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"
     FROM landing_pages WHERE slug = $1 AND is_active = true LIMIT 1`,
    [req.params.slug]
  );
  if (!result.rows.length) {
    res.status(404).json({ success: false, error: "Page not found." });
    return;
  }
  res.status(200).json({ success: true, page: result.rows[0] });
});

export default router;
