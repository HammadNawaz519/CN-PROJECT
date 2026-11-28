import { Router, Request, Response } from "express";
import { query } from "../db/client";
import { CategoryRecord } from "../types";

const router = Router();

/**
 * GET /api/v1/categories
 */
router.get("/", async (_req: Request, res: Response): Promise<void> => {
  const result = await query<CategoryRecord>(
    "SELECT id, slug, name, tagline, image, description, featured FROM categories ORDER BY featured DESC, name ASC"
  );

  res.status(200).json({
    success: true,
    categories: result.rows,
  });
});

export default router;
