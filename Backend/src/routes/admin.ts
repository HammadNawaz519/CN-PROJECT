import { Router, Request, Response, NextFunction } from "express";
import { query } from "../db/client";
import { authenticateToken, requireAdmin } from "../security/middleware";

const router = Router();

// Enforce admin authentication across all /api/v1/admin/* endpoints
router.use(authenticateToken, requireAdmin);

/**
 * GET /api/v1/admin/overview
 * Dashboard analytics & metrics
 */
router.get("/overview", async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const [salesRes, ordersRes, productsRes, inquiriesRes, recentOrdersRes] = await Promise.all([
      query("SELECT COALESCE(SUM(total), 0) AS total_sales FROM orders WHERE status != 'CANCELLED'"),
      query("SELECT COUNT(*) AS total_orders FROM orders"),
      query("SELECT COUNT(*) AS total_products FROM products"),
      query("SELECT COUNT(*) AS total_inquiries FROM inquiries"),
      query("SELECT id, order_number, total, status, created_at FROM orders ORDER BY created_at DESC LIMIT 5"),
    ]);

    res.status(200).json({
      success: true,
      metrics: {
        totalSales: parseFloat(salesRes.rows[0]?.total_sales || 0),
        totalOrders: parseInt(ordersRes.rows[0]?.total_orders || 0, 10),
        totalProducts: parseInt(productsRes.rows[0]?.total_products || 0, 10),
        totalInquiries: parseInt(inquiriesRes.rows[0]?.total_inquiries || 0, 10),
      },
      recentOrders: recentOrdersRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/admin/analytics
 */
router.get("/analytics", async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const topProducts = await query(
      `SELECT p.name, COUNT(oi.id) AS units_sold, SUM(oi.price * oi.quantity) AS revenue
       FROM order_items oi
       JOIN products p ON oi.product_id = p.id
       GROUP BY p.name
       ORDER BY revenue DESC
       LIMIT 5`
    );

    res.status(200).json({
      success: true,
      topProducts: topProducts.rows,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
