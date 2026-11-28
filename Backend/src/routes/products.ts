import { Router, Request, Response } from "express";
import { query } from "../db/client";
import { ProductSchema } from "../security/validation";
import { authenticateToken, requireAdmin } from "../security/middleware";
import { ProductRecord } from "../types";

const router = Router();

/**
 * GET /api/v1/products
 * Query parameters: category, featured, search, sort, in_stock
 */
router.get("/", async (req: Request, res: Response): Promise<void> => {
  const { category, featured, search, sort } = req.query;

  let sql = `
    SELECT id, name, slug, category_id, category_slug, category_label, price, original_price,
           description, tag, images, colors, sizes, featured, in_stock, stock_count, created_at, updated_at
    FROM products
    WHERE 1=1
  `;
  const params: any[] = [];

  if (category && typeof category === "string") {
    params.push(category);
    sql += ` AND category_slug = $${params.length}`;
  }

  if (featured === "true") {
    params.push(true);
    sql += ` AND featured = $${params.length}`;
  }

  if (search && typeof search === "string") {
    params.push(`%${search.trim()}%`);
    sql += ` AND (LOWER(name) LIKE LOWER($${params.length}) OR LOWER(description) LIKE LOWER($${params.length}))`;
  }

  if (sort === "price-asc") {
    sql += " ORDER BY price ASC";
  } else if (sort === "price-desc") {
    sql += " ORDER BY price DESC";
  } else {
    sql += " ORDER BY created_at DESC";
  }

  const result = await query<ProductRecord>(sql, params);
  res.status(200).json({
    success: true,
    count: result.rows.length,
    products: result.rows,
  });
});

/**
 * GET /api/v1/products/:idOrSlug
 */
router.get("/:idOrSlug", async (req: Request, res: Response): Promise<void> => {
  const param = req.params.idOrSlug;
  const result = await query<ProductRecord>(
    `SELECT id, name, slug, category_id, category_slug, category_label, price, original_price,
            description, tag, images, colors, sizes, featured, in_stock, stock_count, created_at, updated_at
     FROM products
     WHERE id = $1 OR slug = $1`,
    [param]
  );

  const product = result.rows[0];
  if (!product) {
    res.status(404).json({ success: false, error: "Product not found." });
    return;
  }

  res.status(200).json({ success: true, product });
});

/**
 * POST /api/v1/products (Admin only)
 */
router.post("/", authenticateToken, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const parse = ProductSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({
      success: false,
      error: parse.error.errors[0]?.message || "Validation failed",
    });
    return;
  }

  const p = parse.data;
  const id = `prod_${Date.now()}`;

  const result = await query<ProductRecord>(
    `INSERT INTO products (id, name, slug, category_id, category_slug, category_label, price, original_price, description, tag, images, colors, sizes, featured, in_stock, stock_count)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
     RETURNING *`,
    [
      id,
      p.name,
      p.slug,
      p.category_id || null,
      p.category_slug,
      p.category_label,
      p.price,
      p.original_price || null,
      p.description,
      p.tag || "NEW",
      p.images,
      JSON.stringify(p.colors),
      p.sizes,
      p.featured,
      p.in_stock,
      p.stock_count,
    ]
  );

  res.status(201).json({
    success: true,
    product: result.rows[0],
    message: "Product created successfully.",
  });
});

/**
 * PUT /api/v1/products/:id (Admin only)
 */
router.put("/:id", authenticateToken, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const id = req.params.id;
  const parse = ProductSchema.partial().safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({
      success: false,
      error: parse.error.errors[0]?.message || "Validation failed",
    });
    return;
  }

  const p = parse.data;
  const existing = await query("SELECT id FROM products WHERE id = $1", [id]);
  if (existing.rows.length === 0) {
    res.status(404).json({ success: false, error: "Product not found." });
    return;
  }

  const result = await query<ProductRecord>(
    `UPDATE products SET
       name = COALESCE($1, name),
       price = COALESCE($2, price),
       description = COALESCE($3, description),
       in_stock = COALESCE($4, in_stock),
       stock_count = COALESCE($5, stock_count),
       updated_at = NOW()
     WHERE id = $6
     RETURNING *`,
    [p.name, p.price, p.description, p.in_stock, p.stock_count, id]
  );

  res.status(200).json({
    success: true,
    product: result.rows[0],
    message: "Product updated successfully.",
  });
});

/**
 * DELETE /api/v1/products/:id (Admin only)
 */
router.delete("/:id", authenticateToken, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const id = req.params.id;
  const result = await query("DELETE FROM products WHERE id = $1 RETURNING id", [id]);
  if (result.rows.length === 0) {
    res.status(404).json({ success: false, error: "Product not found." });
    return;
  }

  res.status(200).json({
    success: true,
    message: "Product deleted successfully.",
  });
});

export default router;
