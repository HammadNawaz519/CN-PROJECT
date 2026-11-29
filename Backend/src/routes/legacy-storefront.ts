import { Router, Request, Response, NextFunction, RequestHandler } from "express";
import { randomUUID } from "crypto";
import { query } from "../db/client";
import { AUTH_COOKIE_NAME } from "../security/auth";
import { authenticateToken } from "../security/middleware";

const router = Router();
const asyncRoute = (
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>
): RequestHandler => (req, res, next) => {
  void handler(req, res, next).catch(next);
};

const optionalAuth: RequestHandler = (req, res, next) => {
  if (!req.cookies?.[AUTH_COOKIE_NAME] && !req.headers.authorization?.startsWith("Bearer ")) {
    next();
    return;
  }
  authenticateToken(req, res, next);
};

router.get(
  "/media/:id",
  asyncRoute(async (req, res) => {
    const result = await query<{ mime_type: string; data: Buffer | null }>(
      "SELECT mime_type, data FROM media_assets WHERE id = $1 LIMIT 1",
      [req.params.id]
    );
    const asset = result.rows[0];
    if (!asset?.data) {
      res.status(404).json({ success: false, error: "Image not found." });
      return;
    }
    res.setHeader("Content-Type", asset.mime_type);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(asset.data);
  })
);

router.get(
  "/cart",
  authenticateToken,
  asyncRoute(async (req, res) => {
    const result = await query("SELECT items FROM user_carts WHERE user_id = $1", [req.user!.userId]);
    res.json({ success: true, items: result.rows[0]?.items || [] });
  })
);

router.post(
  "/cart",
  authenticateToken,
  asyncRoute(async (req, res) => {
    if (!Array.isArray(req.body?.items)) {
      res.status(400).json({ success: false, error: "Cart items must be an array." });
      return;
    }

    const incoming = req.body.items.filter(
      (item: any) =>
        item &&
        typeof item.productId === "string" &&
        typeof item.name === "string" &&
        Number.isInteger(Number(item.quantity)) &&
        Number(item.quantity) > 0
    );
    const existing = req.body.merge
      ? await query<{ items: any[] }>("SELECT items FROM user_carts WHERE user_id = $1", [req.user!.userId])
      : { rows: [] as { items: any[] }[] };
    const merged = new Map<string, any>();
    for (const item of [...(existing.rows[0]?.items || []), ...incoming]) {
      const key = `${item.productId}:${item.size || ""}:${item.color || ""}`;
      const previous = merged.get(key);
      merged.set(key, {
        ...item,
        quantity: Number(item.quantity) + (req.body.merge ? Number(previous?.quantity || 0) : 0),
      });
    }

    const items = [...merged.values()];
    await query(
      `INSERT INTO user_carts (user_id, items, updated_at) VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (user_id) DO UPDATE SET items = EXCLUDED.items, updated_at = NOW()`,
      [req.user!.userId, JSON.stringify(items)]
    );
    res.json({ success: true, items });
  })
);

router.delete(
  "/cart",
  authenticateToken,
  asyncRoute(async (req, res) => {
    await query("DELETE FROM user_carts WHERE user_id = $1", [req.user!.userId]);
    res.json({ success: true });
  })
);

router.post(
  "/cart/validate",
  asyncRoute(async (req, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) {
      res.status(400).json({ success: false, error: "The cart is empty." });
      return;
    }

    let subtotal = 0;
    for (const item of items) {
      const quantity = Number(item?.quantity);
      if (typeof item?.productId !== "string" || !Number.isInteger(quantity) || quantity < 1) {
        res.status(400).json({ success: false, error: "Cart contains an invalid item." });
        return;
      }
      const product = await query<{ price: string; stock_count: number; in_stock: boolean }>(
        "SELECT price, stock_count, in_stock FROM products WHERE id = $1",
        [item.productId]
      );
      if (!product.rows[0] || !product.rows[0].in_stock || quantity > product.rows[0].stock_count) {
        res.status(409).json({ success: false, error: "A cart item is unavailable or exceeds available stock." });
        return;
      }
      subtotal += Number(product.rows[0].price) * quantity;
    }

    const settings = await query<{ free_shipping_threshold: string; flat_shipping_rate: string }>(
      "SELECT free_shipping_threshold, flat_shipping_rate FROM store_settings LIMIT 1"
    );
    const shipping = subtotal >= Number(settings.rows[0]?.free_shipping_threshold || 0)
      ? 0
      : Number(settings.rows[0]?.flat_shipping_rate || 0);

    let discount = 0;
    let promoApplied: string | null = null;
    const promoCode = String(req.body?.promoCode || "").trim();
    if (promoCode) {
      const promo = await query<{ type: string; value: string; min_order: string; usage_limit: number | null; usage_count: number; expires_at: Date | null }>(
        `SELECT type, value, min_order, usage_limit, usage_count, expires_at
         FROM discounts WHERE UPPER(code) = UPPER($1) AND active = true LIMIT 1`,
        [promoCode]
      );
      const row = promo.rows[0];
      if (
        row &&
        subtotal >= Number(row.min_order || 0) &&
        (row.usage_limit === null || row.usage_count < row.usage_limit) &&
        (!row.expires_at || new Date(row.expires_at).getTime() > Date.now())
      ) {
        discount = Math.min(
          subtotal,
          row.type === "percentage" ? subtotal * Number(row.value) / 100 : Number(row.value)
        );
        promoApplied = promoCode;
      }
    }

    const roundedDiscount = Math.round(discount * 100) / 100;
    res.json({
      success: true,
      cart: {
        subtotal: Math.round(subtotal * 100) / 100,
        discount: roundedDiscount,
        shipping,
        total: Math.max(0, Math.round((subtotal - roundedDiscount + shipping) * 100) / 100),
        promoApplied,
      },
    });
  })
);

router.get(
  "/wishlist",
  authenticateToken,
  asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT p.id, p.name, p.price, p.images, p.slug
       FROM user_wishlist w JOIN products p ON p.id = w.product_id
       WHERE w.user_id = $1 ORDER BY w.added_at DESC`,
      [req.user!.userId]
    );
    res.json({
      success: true,
      productIds: result.rows.map((product) => product.id),
      products: result.rows,
    });
  })
);

router.post(
  "/wishlist",
  authenticateToken,
  asyncRoute(async (req, res) => {
    const productId = String(req.body?.productId || "");
    if (!productId) {
      res.status(400).json({ success: false, error: "A product id is required." });
      return;
    }
    if (req.body?.remove) {
      await query("DELETE FROM user_wishlist WHERE user_id = $1 AND product_id = $2", [req.user!.userId, productId]);
    } else {
      await query(
        `INSERT INTO user_wishlist (user_id, product_id) VALUES ($1, $2)
         ON CONFLICT (user_id, product_id) DO NOTHING`,
        [req.user!.userId, productId]
      );
    }
    res.json({ ok: true });
  })
);

router.get(
  "/search",
  asyncRoute(async (req, res) => {
    const search = String(req.query.q || "").trim();
    if (!search) {
      res.json({ success: true, results: [] });
      return;
    }
    const result = await query(
      `SELECT id, name, slug, category_slug AS category, category_label AS "categoryLabel",
              price, original_price AS "originalPrice", description, tag, images, colors, sizes,
              featured, in_stock AS "inStock", stock_count AS "stockCount"
       FROM products
       WHERE name ILIKE $1 OR description ILIKE $1 OR tag ILIKE $1 OR category_label ILIKE $1
       ORDER BY featured DESC, name LIMIT 30`,
      [`%${search}%`]
    );
    res.json({ success: true, results: result.rows });
  })
);

router.get(
  "/search/trending",
  asyncRoute(async (_req, res) => {
    const result = await query("SELECT query FROM search_queries ORDER BY count DESC, last_searched_at DESC LIMIT 5");
    res.json({ success: true, terms: result.rows.map((row) => row.query) });
  })
);

router.post(
  "/search/record",
  asyncRoute(async (req, res) => {
    const term = String(req.body?.query || "").trim().slice(0, 100);
    if (term) {
      await query(
        `INSERT INTO search_queries (query, count, last_searched_at) VALUES ($1, 1, NOW())
         ON CONFLICT (query) DO UPDATE SET count = search_queries.count + 1, last_searched_at = NOW()`,
        [term]
      );
    }
    res.json({ success: true });
  })
);

router.get(
  "/reviews",
  asyncRoute(async (req, res) => {
    const productId = String(req.query.productId || "");
    if (!productId) {
      res.status(400).json({ success: false, error: "A product id is required." });
      return;
    }
    const result = await query(
      `SELECT id, product_id AS "productId", product_name AS "productName", user_id AS "userId",
              order_id AS "orderId", order_item_id AS "orderItemId", customer_name AS "customerName",
              customer_email AS "customerEmail", rating, comment, status,
              verified_purchase AS "verifiedPurchase", created_at AS "createdAt"
       FROM reviews WHERE product_id = $1 AND status = 'approved'
       ORDER BY created_at DESC LIMIT 100`,
      [productId]
    );
    const summary = await query(
      `SELECT COALESCE(AVG(rating), 0)::numeric(4,2) AS "averageRating",
              COUNT(*)::int AS "reviewCount",
              COUNT(*) FILTER (WHERE rating = 5)::int AS five,
              COUNT(*) FILTER (WHERE rating = 4)::int AS four,
              COUNT(*) FILTER (WHERE rating = 3)::int AS three,
              COUNT(*) FILTER (WHERE rating = 2)::int AS two,
              COUNT(*) FILTER (WHERE rating = 1)::int AS one
       FROM reviews WHERE product_id = $1 AND status = 'approved'`,
      [productId]
    );
    const stats = summary.rows[0];
    res.json({
      success: true,
      reviews: result.rows,
      summary: {
        averageRating: Number(stats.averageRating),
        reviewCount: stats.reviewCount,
        distribution: { 5: stats.five, 4: stats.four, 3: stats.three, 2: stats.two, 1: stats.one },
      },
    });
  })
);

router.get(
  "/reviews/eligibility",
  optionalAuth,
  asyncRoute(async (req, res) => {
    if (!req.user) {
      res.json({ authenticated: false, eligible: false, hasReviewed: false });
      return;
    }
    const productId = typeof req.query.productId === "string" ? req.query.productId : null;
    const orderId = typeof req.query.orderId === "string" ? req.query.orderId : null;
    const reviewed = productId
      ? await query("SELECT id FROM reviews WHERE user_id = $1 AND product_id = $2 LIMIT 1", [req.user.userId, productId])
      : { rows: [] };
    const eligible = await query(
      `SELECT o.id AS "orderId", o.order_number AS "orderNumber", oi.id AS "orderItemId"
       FROM orders o JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = $1 AND o.status = 'DELIVERED'
         AND ($2::varchar IS NULL OR oi.product_id = $2)
         AND ($3::varchar IS NULL OR o.id = $3)
         AND NOT EXISTS (
           SELECT 1 FROM reviews r WHERE r.user_id = $1 AND r.product_id = oi.product_id
         )
       ORDER BY o.created_at DESC LIMIT 1`,
      [req.user.userId, productId, orderId]
    );
    res.json({
      authenticated: true,
      eligible: eligible.rows.length > 0 && reviewed.rows.length === 0,
      hasReviewed: reviewed.rows.length > 0,
      ...(eligible.rows[0] || {}),
    });
  })
);

router.get(
  "/reviews/mine",
  authenticateToken,
  asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT id, product_id AS "productId", product_name AS "productName", order_id AS "orderId",
              rating, comment, status, created_at AS "createdAt"
       FROM reviews WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.user!.userId]
    );
    res.json({ success: true, reviews: result.rows });
  })
);

router.post(
  "/reviews",
  authenticateToken,
  asyncRoute(async (req, res) => {
    const productId = String(req.body?.productId || "");
    const orderId = String(req.body?.orderId || "");
    const comment = String(req.body?.comment || "").trim();
    const rating = Number(req.body?.rating);
    if (!productId || !orderId || comment.length < 3 || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ success: false, error: "A product, delivered order, 1-5 rating, and review are required." });
      return;
    }
    const purchase = await query(
      `SELECT p.name AS "productName", u.name AS "customerName", u.email AS "customerEmail",
              oi.id AS "orderItemId"
       FROM orders o JOIN order_items oi ON oi.order_id = o.id
       JOIN products p ON p.id = oi.product_id JOIN users u ON u.id = o.user_id
       WHERE o.id = $1 AND o.user_id = $2 AND o.status = 'DELIVERED'
         AND oi.product_id = $3
         AND ($4::varchar IS NULL OR oi.id = $4)
       LIMIT 1`,
      [orderId, req.user!.userId, productId, req.body?.orderItemId || null]
    );
    if (!purchase.rows[0]) {
      res.status(403).json({ success: false, error: "A review can only be submitted for a delivered purchase." });
      return;
    }
    const id = `rev_${randomUUID()}`;
    const created = await query(
      `INSERT INTO reviews
         (id, product_id, user_id, order_id, order_item_id, product_name, customer_name,
          customer_email, rating, comment, status, verified_purchase)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending', true)
       RETURNING id, product_id AS "productId", product_name AS "productName",
                 user_id AS "userId", order_id AS "orderId", order_item_id AS "orderItemId",
                 customer_name AS "customerName", customer_email AS "customerEmail",
                 rating, comment, status, verified_purchase AS "verifiedPurchase",
                 created_at AS "createdAt"`,
      [id, productId, req.user!.userId, orderId, purchase.rows[0].orderItemId, purchase.rows[0].productName,
        purchase.rows[0].customerName, purchase.rows[0].customerEmail, rating, comment]
    );
    res.status(201).json({ success: true, review: created.rows[0] });
  })
);

router.post(
  "/newsletter",
  asyncRoute(async (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ success: false, error: "A valid email address is required." });
      return;
    }
    await query(
      "INSERT INTO newsletter_subscribers (email) VALUES ($1) ON CONFLICT (email) DO NOTHING",
      [email]
    );
    res.status(201).json({ success: true, message: "Thanks for subscribing." });
  })
);

router.post(
  "/orders/:id/cancel",
  authenticateToken,
  asyncRoute(async (req, res) => {
    const result = await query(
      `UPDATE orders SET status = 'CANCELLED', updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status IN ('PENDING', 'CONFIRMED')
       RETURNING id`,
      [req.params.id, req.user!.userId]
    );
    if (!result.rows.length) {
      res.status(409).json({ success: false, error: "This order cannot be cancelled." });
      return;
    }
    res.json({ success: true });
  })
);

export default router;
