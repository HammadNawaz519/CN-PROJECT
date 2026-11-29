import { Router, Request, Response, NextFunction, RequestHandler } from "express";
import express from "express";
import { randomUUID } from "crypto";
import { query } from "../db/client";
import { authenticateToken, requireAdmin } from "../security/middleware";
import { hashPassword, verifyPassword } from "../security/auth";

const router = Router();
const asyncRoute = (
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>
): RequestHandler => (req, res, next) => {
  void handler(req, res, next).catch(next);
};

const slugify = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const asBool = (value: unknown): boolean => value === true || value === "true";
const asNumber = (value: unknown, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

router.use(authenticateToken, requireAdmin);

router.get(
  "/storage",
  asyncRoute(async (_req, res) => {
    const [database, media, products, orders] = await Promise.all([
      query<{ bytes: string }>("SELECT pg_database_size(current_database())::text AS bytes"),
      query<{ count: number; bytes: string }>(
        "SELECT COUNT(*)::int AS count, COALESCE(SUM(size_bytes), 0)::text AS bytes FROM media_assets"
      ),
      query<{ count: number; images: number }>(
        `SELECT COUNT(*)::int AS count,
                COALESCE(SUM(COALESCE(array_length(images, 1), 0)), 0)::int AS images
         FROM products`
      ),
      query<{ count: number }>("SELECT COUNT(*)::int AS count FROM orders"),
    ]);
    const dbSizeBytes = Number(database.rows[0].bytes);
    const mediaSizeBytes = Number(media.rows[0].bytes);
    const dataSizeBytes = Math.max(0, dbSizeBytes - mediaSizeBytes);
    const formatBytes = (bytes: number): string =>
      bytes < 1024 * 1024
        ? `${(bytes / 1024).toFixed(1)} KB`
        : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    const dbSizeFormatted = formatBytes(dbSizeBytes);
    const mediaSizeFormatted = formatBytes(mediaSizeBytes);
    const dataSizeFormatted = formatBytes(dataSizeBytes);
    res.json({
      success: true,
      storage: {
        dbSizeBytes, dbSizeFormatted,
        mediaSizeBytes, mediaSizeFormatted, mediaCount: media.rows[0].count,
        dataSizeBytes, dataSizeFormatted,
        bucketUsedBytes: mediaSizeBytes, bucketUsedFormatted: mediaSizeFormatted,
        bucketCount: media.rows[0].count,
        productImagesCount: products.rows[0].images,
        productsCount: products.rows[0].count, ordersCount: orders.rows[0].count,
        timestamp: new Date().toISOString(),
      },
    });
  })
);

router.get(
  "/security/wipe-password",
  asyncRoute(async (req, res) => {
    const result = await query("SELECT wipe_pass_hash FROM users WHERE id = $1", [req.user!.userId]);
    res.json({ success: true, set: Boolean(result.rows[0]?.wipe_pass_hash) });
  })
);

router.post(
  "/security/wipe-password",
  asyncRoute(async (req, res) => {
    const current = String(req.body?.current || "");
    const newPassword = String(req.body?.newPassword || "");
    if (newPassword.length < 8) {
      res.status(400).json({ success: false, error: "Wipe password must contain at least 8 characters." });
      return;
    }
    const result = await query<{ wipe_pass_hash: string | null }>(
      "SELECT wipe_pass_hash FROM users WHERE id = $1",
      [req.user!.userId]
    );
    const existingHash = result.rows[0]?.wipe_pass_hash;
    if (existingHash && !(await verifyPassword(current, existingHash))) {
      res.status(403).json({ success: false, error: "Current wipe password is incorrect." });
      return;
    }
    const passwordHash = await hashPassword(newPassword);
    await query("UPDATE users SET wipe_pass_hash = $1, updated_at = NOW() WHERE id = $2", [
      passwordHash,
      req.user!.userId,
    ]);
    res.json({ success: true });
  })
);

router.post(
  "/db/reset",
  asyncRoute(async (_req, res) => {
    res.status(501).json({
      success: false,
      error: "In-app database reset is disabled to protect local PostgreSQL data.",
    });
  })
);

router.post(
  "/upload",
  express.raw({ type: "multipart/form-data", limit: "8mb" }),
  asyncRoute(async (req, res) => {
    const contentType = String(req.headers["content-type"] || "");
    const boundary = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/)?.slice(1).find(Boolean)?.trim();
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!boundary || body.length === 0) {
      res.status(400).json({ success: false, error: "A multipart image file is required." });
      return;
    }

    const delimiter = Buffer.from(`--${boundary}`);
    const partStart = body.indexOf(delimiter);
    const headersEnd = body.indexOf(Buffer.from("\r\n\r\n"), partStart);
    const nextPart = body.indexOf(delimiter, headersEnd + 4);
    if (partStart < 0 || headersEnd < 0 || nextPart < 0) {
      res.status(400).json({ success: false, error: "The uploaded file could not be parsed." });
      return;
    }
    const headers = body.subarray(partStart, headersEnd).toString("utf8");
    const filename = headers.match(/filename="([^"]+)"/i)?.[1];
    const mimeType = headers.match(/content-type:\s*([^\r\n]+)/i)?.[1]?.trim().toLowerCase();
    const file = body.subarray(headersEnd + 4, Math.max(headersEnd + 4, nextPart - 2));
    const signatureMatches =
      (mimeType === "image/png" && file.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
      (mimeType === "image/jpeg" && file[0] === 0xff && file[1] === 0xd8 && file[2] === 0xff) ||
      (mimeType === "image/webp" && file.toString("ascii", 0, 4) === "RIFF" && file.toString("ascii", 8, 12) === "WEBP") ||
      (mimeType === "image/gif" && /^GIF8[79]a$/.test(file.toString("ascii", 0, 6)));
    if (!filename || !signatureMatches) {
      res.status(415).json({ success: false, error: "Upload a valid PNG, JPEG, WebP, or GIF image." });
      return;
    }

    const id = `media_${randomUUID()}`;
    const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200) || "image";
    await query(
      "INSERT INTO media_assets (id, filename, mime_type, size_bytes, data) VALUES ($1, $2, $3, $4, $5)",
      [id, safeFilename, mimeType, file.length, file]
    );
    res.status(201).json({ success: true, url: `/api/media/${id}` });
  })
);

router.post(
  "/color-hex",
  asyncRoute(async (req, res) => {
    const colorName = String(req.body?.colorName || "").trim().toLowerCase();
    const palette: Record<string, string> = {
      black: "#000000", white: "#FFFFFF", red: "#FF0000", blue: "#0000FF",
      green: "#008000", yellow: "#FFFF00", orange: "#FFA500", purple: "#800080",
      pink: "#FFC0CB", brown: "#A52A2A", navy: "#000080", beige: "#F5F5DC",
      gray: "#808080", grey: "#808080", cream: "#FFFDD0", burgundy: "#800020",
    };
    const hex = palette[colorName];
    if (!hex) {
      res.status(422).json({ success: false, error: "No local color suggestion is available for that name." });
      return;
    }
    res.json({ success: true, hex });
  })
);

router.post(
  "/orders/:id/bank-payment-decision",
  asyncRoute(async (req, res) => {
    const decision = String(req.body?.decision || "").toUpperCase();
    if (decision !== "APPROVE" && decision !== "REJECT") {
      res.status(400).json({ success: false, error: "Decision must be APPROVE or REJECT." });
      return;
    }
    if (decision === "REJECT" && !String(req.body?.reason || "").trim()) {
      res.status(400).json({ success: false, error: "A rejection reason is required." });
      return;
    }
    const paymentStatus = decision === "APPROVE" ? "PAID" : "PENDING_VERIFICATION";
    const status = decision === "APPROVE" ? "VERIFIED" : "AWAITING_PAYMENT_VERIFICATION";
    const result = await query(
      `UPDATE orders
       SET payment_status = $2, status = $3,
           payment_history = payment_history || jsonb_build_array(
             jsonb_build_object(
               'action', $4, 'reason', $5, 'adminUserId', $6, 'timestamp', NOW()
             )
           ),
           updated_at = NOW()
       WHERE id = $1 AND payment_method = 'bank_transfer'
         AND payment_status IN ('PENDING', 'PENDING_VERIFICATION')
       RETURNING id, order_number AS "orderNumber", status, payment_status AS "paymentStatus",
                 payment_method AS "paymentMethod", total, shipping_address AS "shippingAddress",
                 payment_history AS "paymentHistory", created_at AS "createdAt"`,
      [req.params.id, paymentStatus, status, decision, String(req.body?.reason || "").trim(), req.user!.userId]
    );
    if (!result.rows.length) {
      res.status(409).json({ success: false, error: "This bank-transfer payment is not awaiting a decision." });
      return;
    }
    res.json({ success: true, order: result.rows[0] });
  })
);

router.get(
  "/metrics",
  asyncRoute(async (_req, res) => {
    const [orders, sales, customers, products, lowStock, statuses, recentOrders] = await Promise.all([
      query("SELECT COUNT(*)::int AS count FROM orders"),
      query("SELECT COALESCE(SUM(total), 0)::numeric AS total FROM orders WHERE status <> 'CANCELLED'"),
      query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'user'"),
      query("SELECT COUNT(*)::int AS count FROM products"),
      query("SELECT COUNT(*)::int AS count FROM products WHERE stock_count <= 5"),
      query("SELECT status, COUNT(*)::int AS count FROM orders GROUP BY status"),
      query(
        `SELECT o.id, o.order_number AS "orderNumber", o.total, o.status,
                o.created_at AS "createdAt", o.shipping_address AS "shippingAddress"
         FROM orders o ORDER BY o.created_at DESC LIMIT 8`
      ),
    ]);

    const pipeline = Object.fromEntries(statuses.rows.map((row) => [String(row.status).toLowerCase(), row.count]));
    res.json({
      success: true,
      metrics: {
        totalRevenue: Number(sales.rows[0].total),
        totalOrders: orders.rows[0].count,
        pendingOrders: pipeline.pending || 0,
        processingOrders: (pipeline.processing || 0) + (pipeline.preparing || 0),
        shippedOrders: pipeline.shipped || 0,
        deliveredOrders: pipeline.delivered || 0,
        cancelledOrders: pipeline.cancelled || 0,
        totalCustomers: customers.rows[0].count,
        totalProducts: products.rows[0].count,
        lowStockCount: lowStock.rows[0].count,
        outOfStockCount: pipeline.out_of_stock || 0,
      },
      pipeline,
      recentOrders: recentOrders.rows,
      lowStockProducts: [],
      finance: {},
    });
  })
);

const productFields = `
  id, name, slug, category_id AS "categoryId", category_slug AS category,
  category_label AS "categoryLabel", price, original_price AS "originalPrice",
  description, tag, images, colors, sizes, featured, in_stock AS "inStock",
  stock_count AS "stockCount", weight, created_at AS "createdAt", updated_at AS "updatedAt"`;

router.get(
  "/products",
  asyncRoute(async (req, res) => {
    const params: unknown[] = [];
    let where = "WHERE TRUE";
    if (typeof req.query.category === "string" && req.query.category !== "all") {
      params.push(req.query.category);
      where += ` AND category_slug = $${params.length}`;
    }
    if (typeof req.query.search === "string" && req.query.search.trim()) {
      params.push(`%${req.query.search.trim()}%`);
      where += ` AND (name ILIKE $${params.length} OR description ILIKE $${params.length})`;
    }
    const result = await query(
      `SELECT ${productFields} FROM products ${where} ORDER BY created_at DESC`,
      params
    );
    res.json({ success: true, products: result.rows });
  })
);

router.post(
  "/products",
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const name = String(body.name || "").trim();
    const price = asNumber(body.price, -1);
    if (name.length < 2 || price <= 0) {
      res.status(400).json({ success: false, error: "Product name and a positive price are required." });
      return;
    }
    const categorySlug = slugify(String(body.category || "general"));
    const category = await query<{ id: string; name: string }>(
      "SELECT id, name FROM categories WHERE slug = $1 OR id = $1 LIMIT 1",
      [categorySlug]
    );
    const categoryId = category.rows[0]?.id || null;
    const categoryLabel = String(body.categoryLabel || category.rows[0]?.name || categorySlug);
    const id = `prod_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const slug = `${slugify(name)}-${id.slice(-5)}`;
    const stockCount = Math.max(0, Math.floor(asNumber(body.stockCount)));
    const result = await query(
      `INSERT INTO products
         (id, name, slug, category_id, category_slug, category_label, price, original_price,
          description, tag, images, colors, sizes, featured, in_stock, stock_count, weight)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17)
       RETURNING ${productFields}`,
      [
        id,
        name,
        slug,
        categoryId,
        categorySlug,
        categoryLabel,
        price,
        body.originalPrice ? asNumber(body.originalPrice) : null,
        String(body.description || ""),
        String(body.tag || "NEW"),
        Array.isArray(body.images) ? body.images : [],
        JSON.stringify(Array.isArray(body.colors) ? body.colors : []),
        Array.isArray(body.sizes) ? body.sizes : [],
        asBool(body.featured),
        stockCount > 0,
        stockCount,
        Math.max(0, asNumber(body.weight)),
      ]
    );
    res.status(201).json({ success: true, product: result.rows[0] });
  })
);

router.patch(
  "/products",
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const id = String(body.id || "");
    if (!id) {
      res.status(400).json({ success: false, error: "Product id is required." });
      return;
    }
    const categorySlug = body.category ? slugify(String(body.category)) : undefined;
    const category = categorySlug
      ? await query<{ id: string; name: string }>(
          "SELECT id, name FROM categories WHERE slug = $1 OR id = $1 LIMIT 1",
          [categorySlug]
        )
      : null;
    const result = await query(
      `UPDATE products SET
         name = COALESCE($1, name),
         category_id = COALESCE($2, category_id),
         category_slug = COALESCE($3, category_slug),
         category_label = COALESCE($4, category_label),
         price = COALESCE($5, price),
         original_price = COALESCE($6, original_price),
         description = COALESCE($7, description),
         tag = COALESCE($8, tag),
         images = COALESCE($9, images),
         colors = COALESCE($10::jsonb, colors),
         sizes = COALESCE($11, sizes),
         featured = COALESCE($12, featured),
         stock_count = COALESCE($13, stock_count),
         in_stock = CASE WHEN $13::integer IS NULL THEN in_stock ELSE $13::integer > 0 END,
         weight = COALESCE($14, weight),
         updated_at = NOW()
       WHERE id = $15
       RETURNING ${productFields}`,
      [
        body.name === undefined ? null : String(body.name).trim(),
        category?.rows[0]?.id || null,
        categorySlug || null,
        body.categoryLabel === undefined ? category?.rows[0]?.name || null : String(body.categoryLabel),
        body.price === undefined ? null : asNumber(body.price),
        body.originalPrice === undefined ? null : asNumber(body.originalPrice),
        body.description === undefined ? null : String(body.description),
        body.tag === undefined ? null : String(body.tag),
        Array.isArray(body.images) ? body.images : null,
        Array.isArray(body.colors) ? JSON.stringify(body.colors) : null,
        Array.isArray(body.sizes) ? body.sizes : null,
        typeof body.featured === "boolean" ? body.featured : null,
        body.stockCount === undefined ? null : Math.max(0, Math.floor(asNumber(body.stockCount))),
        body.weight === undefined ? null : Math.max(0, asNumber(body.weight)),
        id,
      ]
    );
    if (result.rows.length === 0) {
      res.status(404).json({ success: false, error: "Product not found." });
      return;
    }
    res.json({ success: true, product: result.rows[0] });
  })
);

router.delete(
  "/products",
  asyncRoute(async (req, res) => {
    const id = String(req.query.id || "");
    if (!id) {
      res.status(400).json({ success: false, error: "Product id is required." });
      return;
    }
    const result = await query("DELETE FROM products WHERE id = $1 RETURNING id", [id]);
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Product not found." });
      return;
    }
    res.json({ success: true, archived: false });
  })
);

router.get(
  "/categories",
  asyncRoute(async (_req, res) => {
    const result = await query(
      `SELECT c.id, c.slug, c.name, c.tagline, c.image, c.description, c.featured,
              c.target_page AS "targetPage", COUNT(p.id)::int AS "productCount"
       FROM categories c LEFT JOIN products p ON p.category_id = c.id
       GROUP BY c.id ORDER BY c.featured DESC, c.name`
    );
    res.json({ success: true, categories: result.rows });
  })
);

router.post(
  "/categories",
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const name = String(body.name || "").trim();
    const image = String(body.image || "").trim();
    if (name.length < 2 || !image) {
      res.status(400).json({ success: false, error: "Category name and image are required." });
      return;
    }
    const id = `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const slug = slugify(name);
    const result = await query(
      `INSERT INTO categories (id, slug, name, tagline, image, description, featured, target_page)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING id, slug, name, tagline, image, description, featured, target_page AS "targetPage"`,
      [id, slug, name, String(body.tagline || ""), image, String(body.description || ""), asBool(body.featured), body.targetPage || null]
    );
    res.status(201).json({ success: true, category: result.rows[0] });
  })
);

router.patch(
  "/categories",
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const id = String(body.id || "");
    if (!id) {
      res.status(400).json({ success: false, error: "Category id is required." });
      return;
    }
    const result = await query(
      `UPDATE categories SET
         name = COALESCE($1, name), tagline = COALESCE($2, tagline),
         description = COALESCE($3, description), image = COALESCE($4, image),
         featured = COALESCE($5, featured), target_page = $6, updated_at = NOW()
       WHERE id = $7
       RETURNING id, slug, name, tagline, image, description, featured, target_page AS "targetPage"`,
      [
        body.name === undefined ? null : String(body.name).trim(),
        body.tagline === undefined ? null : String(body.tagline),
        body.description === undefined ? null : String(body.description),
        body.image === undefined ? null : String(body.image),
        typeof body.featured === "boolean" ? body.featured : null,
        body.targetPage || null,
        id,
      ]
    );
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Category not found." });
      return;
    }
    res.json({ success: true, category: result.rows[0] });
  })
);

router.delete(
  "/categories",
  asyncRoute(async (req, res) => {
    const id = String(req.query.id || "");
    if (!id) {
      res.status(400).json({ success: false, error: "Category id is required." });
      return;
    }
    const result = await query("DELETE FROM categories WHERE id = $1 RETURNING id", [id]);
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Category not found." });
      return;
    }
    res.json({ success: true });
  })
);

const settingColumns: Record<string, string> = {
  storeName: "store_name",
  supportEmail: "support_email",
  currency: "currency",
  currencySymbol: "currency_symbol",
  freeShippingThreshold: "free_shipping_threshold",
  flatShippingRate: "flat_shipping_rate",
  inventoryAlertThreshold: "inventory_alert_threshold",
  orderNotifications: "order_notifications",
  codEnabled: "cod_enabled",
  bankTransferEnabled: "bank_transfer_enabled",
  bankAccountHolder: "bank_account_holder",
  bankAccountTitle: "bank_account_title",
  bankName: "bank_name",
  bankAccountNumber: "bank_account_number",
  bankIban: "bank_iban",
  bankRaastId: "bank_raast_id",
  bankPaymentContact: "bank_payment_contact",
  bankPaymentInstructions: "bank_payment_instructions",
  bankTransferProofEmail: "bank_transfer_proof_email",
  whatsappSupportNumber: "whatsapp_support_number",
};

const settingsSelect = `SELECT
  id, store_name AS "storeName", support_email AS "supportEmail", currency,
  currency_symbol AS "currencySymbol", free_shipping_threshold AS "freeShippingThreshold",
  flat_shipping_rate AS "flatShippingRate", inventory_alert_threshold AS "inventoryAlertThreshold",
  order_notifications AS "orderNotifications", cod_enabled AS "codEnabled",
  bank_transfer_enabled AS "bankTransferEnabled", bank_account_holder AS "bankAccountHolder",
  bank_account_title AS "bankAccountTitle", bank_name AS "bankName",
  bank_account_number AS "bankAccountNumber", bank_iban AS "bankIban",
  bank_raast_id AS "bankRaastId", bank_payment_contact AS "bankPaymentContact",
  bank_payment_instructions AS "bankPaymentInstructions",
  bank_transfer_proof_email AS "bankTransferProofEmail",
  whatsapp_support_number AS "whatsappSupportNumber"
  FROM store_settings WHERE id = 'primary'`;

router.get(
  "/settings",
  asyncRoute(async (_req, res) => {
    await query("INSERT INTO store_settings (id) VALUES ('primary') ON CONFLICT (id) DO NOTHING");
    const result = await query(settingsSelect);
    res.json({ success: true, settings: result.rows[0] });
  })
);

router.patch(
  "/settings",
  asyncRoute(async (req, res) => {
    const entries = Object.entries(req.body || {}).filter(([key]) => settingColumns[key]);
    if (entries.length === 0) {
      res.status(400).json({ success: false, error: "No supported store settings were provided." });
      return;
    }
    await query("INSERT INTO store_settings (id) VALUES ('primary') ON CONFLICT (id) DO NOTHING");
    const assignments = entries.map(([key], index) => `${settingColumns[key]} = $${index + 1}`).join(", ");
    const values = entries.map(([, value]) => value);
    await query(`UPDATE store_settings SET ${assignments}, updated_at = NOW() WHERE id = 'primary'`, values);
    const result = await query(settingsSelect);
    res.json({ success: true, settings: result.rows[0] });
  })
);

router.get(
  "/inventory",
  asyncRoute(async (req, res) => {
    const params: unknown[] = [];
    let where = "TRUE";
    if (typeof req.query.search === "string" && req.query.search.trim()) {
      params.push(`%${req.query.search.trim()}%`);
      where += ` AND (name ILIKE $${params.length} OR category_label ILIKE $${params.length})`;
    }
    if (req.query.filter === "low") where += " AND stock_count > 0 AND stock_count <= 5";
    if (req.query.filter === "out") where += " AND stock_count = 0";
    const result = await query(
      `SELECT id, name, category_label AS "categoryLabel", images, stock_count AS "stockCount",
              price, stock_count > 0 AND stock_count <= 5 AS "isLowStock",
              stock_count = 0 AS "isOutOfStock"
       FROM products WHERE ${where} ORDER BY stock_count ASC, name`,
      params
    );
    const summary = await query(
      `SELECT COUNT(*)::int AS "totalSKUs", COALESCE(SUM(stock_count),0)::int AS "totalUnits",
              COUNT(*) FILTER (WHERE stock_count > 0 AND stock_count <= 5)::int AS "lowStockCount",
              COUNT(*) FILTER (WHERE stock_count = 0)::int AS "outOfStockCount"
       FROM products`
    );
    res.json({ success: true, inventory: result.rows, summary: summary.rows[0] });
  })
);

router.patch(
  "/inventory",
  asyncRoute(async (req, res) => {
    const id = String(req.body?.id || "");
    const stockCount = Number(req.body?.stockCount);
    if (!id || !Number.isInteger(stockCount) || stockCount < 0) {
      res.status(400).json({ success: false, error: "Product id and a non-negative integer stock count are required." });
      return;
    }
    const result = await query(
      "UPDATE products SET stock_count = $1, in_stock = $1 > 0, updated_at = NOW() WHERE id = $2 RETURNING id, stock_count",
      [stockCount, id]
    );
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Product not found." });
      return;
    }
    res.json({ success: true, product: result.rows[0] });
  })
);

router.get(
  "/customers",
  asyncRoute(async (req, res) => {
    const params: unknown[] = [];
    let where = "u.role = 'user'";
    if (typeof req.query.search === "string" && req.query.search.trim()) {
      params.push(`%${req.query.search.trim()}%`);
      where += ` AND (u.name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
    }
    const result = await query(
      `SELECT u.id, u.name, u.email, u.role, u.created_at AS "createdAt",
              COUNT(o.id)::int AS "totalOrders", COALESCE(SUM(o.total),0)::numeric AS "lifetimeSpend"
       FROM users u LEFT JOIN orders o ON o.user_id = u.id
       WHERE ${where}
       GROUP BY u.id ORDER BY u.created_at DESC`,
      params
    );
    res.json({ success: true, customers: result.rows });
  })
);

router.get(
  "/discounts",
  asyncRoute(async (_req, res) => {
    const result = await query(
      `SELECT id, code, type, value, min_order AS "minOrder", usage_limit AS "usageLimit",
              usage_count AS "usageCount", active, expires_at AS "expiresAt", created_at AS "createdAt"
       FROM discounts ORDER BY created_at DESC`
    );
    res.json({ success: true, discounts: result.rows });
  })
);

router.post(
  "/discounts",
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const code = String(body.code || "").trim().toUpperCase();
    const type = body.type === "fixed" ? "fixed" : "percentage";
    const value = asNumber(body.value);
    if (!code || value <= 0) {
      res.status(400).json({ success: false, error: "Discount code and a positive value are required." });
      return;
    }
    const result = await query(
      `INSERT INTO discounts (id, code, type, value, min_order, active)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, code, type, value, min_order AS "minOrder", usage_count AS "usageCount", active`,
      [`discount_${Date.now()}`, code, type, value, Math.max(0, asNumber(body.minOrder)), asBool(body.active)]
    );
    res.status(201).json({ success: true, discount: result.rows[0] });
  })
);

router.patch(
  "/discounts",
  asyncRoute(async (req, res) => {
    const code = String(req.body?.code || "").trim().toUpperCase();
    if (!code || typeof req.body?.active !== "boolean") {
      res.status(400).json({ success: false, error: "Discount code and active flag are required." });
      return;
    }
    const result = await query("UPDATE discounts SET active = $1 WHERE code = $2 RETURNING code, active", [
      req.body.active,
      code,
    ]);
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Discount code not found." });
      return;
    }
    res.json({ success: true, discount: result.rows[0] });
  })
);

router.delete(
  "/discounts",
  asyncRoute(async (req, res) => {
    const code = String(req.query.code || "").trim().toUpperCase();
    const result = await query("DELETE FROM discounts WHERE code = $1 RETURNING code", [code]);
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Discount code not found." });
      return;
    }
    res.json({ success: true });
  })
);

router.get(
  "/blocked-users",
  asyncRoute(async (_req, res) => {
    const result = await query("SELECT email FROM blocked_users ORDER BY created_at DESC");
    res.json({ success: true, emails: result.rows.map((row) => row.email) });
  })
);

router.post(
  "/blocked-users",
  asyncRoute(async (req, res) => {
    if (!Array.isArray(req.body?.emails)) {
      res.status(400).json({ success: false, error: "An email list is required." });
      return;
    }
    const emails = [...new Set(req.body.emails.map((email: unknown) => String(email).trim().toLowerCase()).filter(Boolean))];
    const client = await (await import("../db/client")).getDatabasePool().connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM blocked_users");
      for (const email of emails) {
        await client.query(
          "INSERT INTO blocked_users (email) VALUES ($1) ON CONFLICT (email) DO NOTHING",
          [email]
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    res.json({ success: true, emails });
  })
);

router.get(
  "/navigation",
  asyncRoute(async (_req, res) => {
    const result = await query(
      `SELECT id, name, href, order_index AS "orderIndex", is_active AS "isActive",
              category_slug AS "categorySlug"
       FROM navigation_items ORDER BY order_index, name`
    );
    res.json({ success: true, navigation: result.rows });
  })
);

router.post(
  "/navigation",
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const name = String(body.name || "").trim();
    const href = String(body.href || "").trim();
    if (!name || !href) {
      res.status(400).json({ success: false, error: "Navigation name and href are required." });
      return;
    }
    const result = await query(
      `INSERT INTO navigation_items (id, name, href, order_index, is_active, category_slug)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, name, href, order_index AS "orderIndex", is_active AS "isActive",
                 category_slug AS "categorySlug"`,
      [`nav_${Date.now()}`, name, href, Math.floor(asNumber(body.orderIndex)), body.isActive !== false, body.categorySlug || null]
    );
    res.status(201).json({ success: true, navigation: result.rows[0] });
  })
);

router.patch(
  "/navigation",
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    if (Array.isArray(body.orderIds)) {
      const current = await query("SELECT id FROM navigation_items ORDER BY order_index, id");
      const ids = body.orderIds.map(String);
      if (ids.length !== current.rows.length || new Set(ids).size !== ids.length ||
          ids.some((id: string) => !current.rows.some((row) => row.id === id))) {
        res.status(400).json({ success: false, error: "Order ids must contain every navigation item exactly once." });
        return;
      }
      const client = await (await import("../db/client")).getDatabasePool().connect();
      try {
        await client.query("BEGIN");
        for (const [index, id] of ids.entries()) {
          await client.query("UPDATE navigation_items SET order_index = $1, updated_at = NOW() WHERE id = $2", [index, id]);
        }
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
      res.json({ success: true });
      return;
    }
    const id = String(body.id || "");
    const result = await query(
      `UPDATE navigation_items SET
         name = COALESCE($1, name), href = COALESCE($2, href),
         order_index = COALESCE($3, order_index), is_active = COALESCE($4, is_active),
         category_slug = $5, updated_at = NOW()
       WHERE id = $6 RETURNING id, name, href, order_index AS "orderIndex",
                           is_active AS "isActive", category_slug AS "categorySlug"`,
      [
        body.name === undefined ? null : String(body.name),
        body.href === undefined ? null : String(body.href),
        body.orderIndex === undefined ? null : Math.floor(asNumber(body.orderIndex)),
        typeof body.isActive === "boolean" ? body.isActive : null,
        body.categorySlug || null,
        id,
      ]
    );
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Navigation item not found." });
      return;
    }
    res.json({ success: true, navigation: result.rows[0] });
  })
);

router.delete(
  "/navigation",
  asyncRoute(async (req, res) => {
    const result = await query("DELETE FROM navigation_items WHERE id = $1 RETURNING id", [req.query.id]);
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Navigation item not found." });
      return;
    }
    res.json({ success: true });
  })
);

router.get(
  "/pages",
  asyncRoute(async (_req, res) => {
    const result = await query(
      `SELECT id, slug, name, body, order_index AS "orderIndex", is_active AS "isActive"
       FROM landing_pages ORDER BY order_index, name`
    );
    res.json({ success: true, pages: result.rows });
  })
);

router.post(
  "/pages",
  asyncRoute(async (req, res) => {
    const name = String(req.body?.name || "").trim();
    if (!name) {
      res.status(400).json({ success: false, error: "Page name is required." });
      return;
    }
    const id = `page_${Date.now()}`;
    const slug = slugify(name);
    const result = await query(
      `INSERT INTO landing_pages (id, slug, name, body, order_index)
       VALUES ($1,$2,$3,$4,(SELECT COUNT(*) FROM landing_pages))
       RETURNING id, slug, name, body, order_index AS "orderIndex", is_active AS "isActive"`,
      [id, slug, name, String(req.body?.body || "")]
    );
    res.status(201).json({ success: true, page: result.rows[0] });
  })
);

router.patch(
  "/pages",
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    if (Array.isArray(body.orderIds)) {
      const existing = await query("SELECT id FROM landing_pages ORDER BY order_index, id");
      const ids = body.orderIds.map(String);
      if (ids.length !== existing.rows.length || new Set(ids).size !== ids.length ||
          ids.some((id: string) => !existing.rows.some((row) => row.id === id))) {
        res.status(400).json({ success: false, error: "Order ids must contain every page exactly once." });
        return;
      }
      for (const [index, id] of ids.entries()) {
        await query("UPDATE landing_pages SET order_index = $1, updated_at = NOW() WHERE id = $2", [index, id]);
      }
      res.json({ success: true });
      return;
    }
    const id = String(body.id || "");
    const result = await query(
      `UPDATE landing_pages SET name = COALESCE($1, name), body = COALESCE($2, body),
          is_active = COALESCE($3, is_active), updated_at = NOW()
       WHERE id = $4 RETURNING id, slug, name, body, order_index AS "orderIndex", is_active AS "isActive"`,
      [
        body.name === undefined ? null : String(body.name).trim(),
        body.body === undefined ? null : String(body.body),
        typeof body.isActive === "boolean" ? body.isActive : null,
        id,
      ]
    );
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Page not found." });
      return;
    }
    res.json({ success: true, page: result.rows[0] });
  })
);

router.delete(
  "/pages",
  asyncRoute(async (req, res) => {
    const result = await query("DELETE FROM landing_pages WHERE id = $1 RETURNING id", [req.query.id]);
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Page not found." });
      return;
    }
    res.json({ success: true });
  })
);

router.get(
  "/reviews",
  asyncRoute(async (_req, res) => {
    const result = await query(
      `SELECT id, product_id AS "productId", product_name AS "productName",
              customer_name AS "authorName", customer_email AS "authorEmail", rating,
              comment, status, verified_purchase AS "verifiedPurchase", created_at AS "createdAt"
       FROM reviews ORDER BY created_at DESC`
    );
    res.json({ success: true, reviews: result.rows });
  })
);

const homepageColumns: Record<string, string> = {
  heroTitle: "hero_title",
  heroSubtitle: "hero_subtitle",
  heroImage: "hero_image",
  heroCtaText: "hero_cta_text",
  heroCtaLink: "hero_cta_link",
  featuredTitle: "featured_title",
  featuredSubtitle: "featured_subtitle",
  editorialTag: "editorial_tag",
  editorialTitle: "editorial_title",
  editorialQuote: "editorial_quote",
  editorialImage1: "editorial_image_1",
  editorialImage2: "editorial_image_2",
  newsletterTitle: "newsletter_title",
  newsletterSubtitle: "newsletter_subtitle",
  heroTextColor: "hero_text_color",
  heroImageFit: "hero_image_fit",
  heroImagePosition: "hero_image_position",
  heroMobileImage: "hero_mobile_image",
  collectionsTitle: "collections_title",
  heroCollectionLabel: "hero_collection_label",
  heroHeadlineLine1: "hero_headline_line1",
  heroHeadlineLine2: "hero_headline_line2",
  heroDescription: "hero_description",
  heroPrimaryBtnText: "hero_primary_btn_text",
  heroPrimaryBtnLink: "hero_primary_btn_link",
  heroSecondaryBtnText: "hero_secondary_btn_text",
  heroSecondaryBtnLink: "hero_secondary_btn_link",
  heroImages: "hero_images",
  heroDefaultImage: "hero_default_image",
  heroShowButtons: "hero_show_buttons",
  heroShowCarousel: "hero_show_carousel",
  heroShowCounter: "hero_show_counter",
};

const camelCaseRow = (row: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase()),
      value,
    ])
  );

async function ensureHomepageConfig() {
  await query("INSERT INTO homepage_config (id) VALUES ('home_default') ON CONFLICT (id) DO NOTHING");
  const result = await query("SELECT * FROM homepage_config WHERE id = 'home_default'");
  return camelCaseRow(result.rows[0]);
}

router.get(
  "/homepage",
  asyncRoute(async (_req, res) => {
    const config = await ensureHomepageConfig();
    res.json({ success: true, config });
  })
);

router.patch(
  "/homepage",
  asyncRoute(async (req, res) => {
    const entries = Object.entries(req.body || {}).filter(([key]) => homepageColumns[key]);
    if (entries.length === 0) {
      res.status(400).json({ success: false, error: "No supported homepage fields were provided." });
      return;
    }
    await query("INSERT INTO homepage_config (id) VALUES ('home_default') ON CONFLICT (id) DO NOTHING");
    const assignments = entries.map(([key], index) =>
      `${homepageColumns[key]} = $${index + 1}${key === "heroImages" ? "::jsonb" : ""}`
    );
    const values = entries.map(([key, value]) => key === "heroImages" ? JSON.stringify(value) : value);
    await query(
      `UPDATE homepage_config SET ${assignments.join(", ")}, updated_at = NOW() WHERE id = 'home_default'`,
      values
    );
    const config = await ensureHomepageConfig();
    res.json({ success: true, config });
  })
);

router.post(
  "/homepage/quote",
  asyncRoute(async (req, res) => {
    const topic = String(req.body?.topic || "").trim();
    if (!topic) {
      res.status(400).json({ success: false, error: "A topic is required." });
      return;
    }
    res.json({
      success: true,
      quote: { quote: `Crafted with intention, ${topic} finds its quiet expression in every detail.` },
    });
  })
);

router.patch(
  "/reviews",
  asyncRoute(async (req, res) => {
    const { id, status } = req.body || {};
    if (!id || !["approved", "rejected", "pending"].includes(status)) {
      res.status(400).json({ success: false, error: "Review id and valid status are required." });
      return;
    }
    const result = await query("UPDATE reviews SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING id, status", [status, id]);
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Review not found." });
      return;
    }
    res.json({ success: true, review: result.rows[0] });
  })
);

router.delete(
  "/reviews",
  asyncRoute(async (req, res) => {
    const result = await query("DELETE FROM reviews WHERE id = $1 RETURNING id", [req.query.id]);
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Review not found." });
      return;
    }
    res.json({ success: true });
  })
);

router.get(
  "/orders",
  asyncRoute(async (req, res) => {
    const params: unknown[] = [];
    let where = "TRUE";
    if (typeof req.query.status === "string" && req.query.status !== "ALL") {
      params.push(req.query.status);
      where += ` AND o.status = $${params.length}`;
    }
    if (typeof req.query.search === "string" && req.query.search.trim()) {
      params.push(`%${req.query.search.trim()}%`);
      where += ` AND (o.order_number ILIKE $${params.length} OR o.shipping_address::text ILIKE $${params.length})`;
    }
    const result = await query(
      `SELECT o.id, o.order_number AS "orderNumber", o.user_id AS "userId",
              o.subtotal, o.discount, o.shipping, o.total, o.status,
              o.payment_status AS "paymentStatus", o.payment_method AS "paymentMethod",
              o.shipping_address AS "shippingAddress", o.notes,
              o.created_at AS "createdAt",
              COALESCE(jsonb_agg(jsonb_build_object(
                'id', i.id, 'productId', i.product_id, 'name', i.name, 'price', i.price,
                'quantity', i.quantity, 'size', i.size, 'color', i.color, 'image', i.image
              )) FILTER (WHERE i.id IS NOT NULL), '[]'::jsonb) AS items
       FROM orders o LEFT JOIN order_items i ON i.order_id = o.id
       WHERE ${where}
       GROUP BY o.id ORDER BY o.created_at DESC`,
      params
    );
    res.json({ success: true, orders: result.rows });
  })
);

router.patch(
  "/orders",
  asyncRoute(async (req, res) => {
    const { orderId } = req.body || {};
    if (!orderId) {
      res.status(400).json({ success: false, error: "Order id is required." });
      return;
    }
    const updates: string[] = [];
    const values: unknown[] = [];
    const allowedStatuses = [
      "PENDING", "CONFIRMED", "PROCESSING", "PREPARING", "VERIFYING_PAYMENT",
      "AWAITING_PAYMENT_VERIFICATION", "VERIFIED", "SHIPPED", "OUT_FOR_DELIVERY",
      "DELIVERED", "CANCELLED", "RETURN_REQUESTED", "RETURNED", "REFUNDED",
    ];
    const allowedPayment = ["PENDING", "PAID", "UNPAID", "PENDING_VERIFICATION", "FAILED", "REFUNDED"];
    if (req.body.status !== undefined) {
      if (!allowedStatuses.includes(req.body.status)) {
        res.status(400).json({ success: false, error: "Invalid order status." });
        return;
      }
      values.push(req.body.status);
      updates.push(`status = $${values.length}`);
    }
    if (req.body.paymentStatus !== undefined) {
      if (!allowedPayment.includes(req.body.paymentStatus)) {
        res.status(400).json({ success: false, error: "Invalid payment status." });
        return;
      }
      values.push(req.body.paymentStatus);
      updates.push(`payment_status = $${values.length}`);
    }
    if (!updates.length) {
      res.status(400).json({ success: false, error: "No supported order update was provided." });
      return;
    }
    values.push(orderId);
    const result = await query(
      `UPDATE orders SET ${updates.join(", ")}, updated_at = NOW()
       WHERE id = $${values.length}
       RETURNING id, order_number AS "orderNumber", status, payment_status AS "paymentStatus"`,
      values
    );
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Order not found." });
      return;
    }
    res.json({ success: true, order: result.rows[0] });
  })
);

router.delete(
  "/orders",
  asyncRoute(async (req, res) => {
    const id = String(req.body?.orderId || "");
    const result = await query("DELETE FROM orders WHERE id = $1 RETURNING id, order_number AS \"orderNumber\"", [id]);
    if (!result.rows.length) {
      res.status(404).json({ success: false, error: "Order not found." });
      return;
    }
    res.json({ success: true, deleted: true, orderNumber: result.rows[0].orderNumber });
  })
);

router.get(
  "/orders/unseen",
  asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT o.id FROM orders o
       LEFT JOIN admin_order_reads r ON r.order_id = o.id AND r.admin_user_id = $1
       WHERE r.order_id IS NULL ORDER BY o.created_at DESC`,
      [req.user!.userId]
    );
    res.json({ success: true, unseenOrderIds: result.rows.map((row) => row.id) });
  })
);

router.post(
  "/orders/seen",
  asyncRoute(async (req, res) => {
    const ids = Array.isArray(req.body?.orderIds) ? req.body.orderIds.map(String) : [];
    if (ids.length) {
      await query(
        `INSERT INTO admin_order_reads (admin_user_id, order_id)
         SELECT $1, unnest($2::varchar[])
         ON CONFLICT (admin_user_id, order_id) DO UPDATE SET read_at = NOW()`,
        [req.user!.userId, ids]
      );
    }
    res.json({ success: true });
  })
);

export default router;
