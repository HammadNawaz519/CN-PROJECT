import { Router, Request, Response } from "express";
import { query } from "../db/client";
import { authenticateToken } from "../security/middleware";
import { OrderRecord } from "../types";

const router = Router();

/**
 * POST /api/v1/orders
 * Places an order with server-side price calculation and validation.
 */
router.post("/", async (req: Request, res: Response): Promise<void> => {
  const { items, shippingAddress, paymentMethod, notes } = req.body;

  if (!items || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ success: false, error: "Cart items are required." });
    return;
  }

  if (!shippingAddress || !shippingAddress.firstName || !shippingAddress.address) {
    res.status(400).json({ success: false, error: "Complete shipping address is required." });
    return;
  }

  // Calculate subtotal from database prices (Server-side price verification)
  let subtotal = 0;
  const verifiedItems: any[] = [];

  for (const item of items) {
    const prodRes = await query("SELECT id, name, price, stock_count, images FROM products WHERE id = $1", [
      item.productId || item.id,
    ]);
    const prod = prodRes.rows[0];
    if (!prod) {
      res.status(400).json({ success: false, error: `Product not found: ${item.name || item.id}` });
      return;
    }

    const qty = parseInt(item.quantity, 10) || 1;
    const itemTotal = Number(prod.price) * qty;
    subtotal += itemTotal;

    verifiedItems.push({
      productId: prod.id,
      name: prod.name,
      price: Number(prod.price),
      quantity: qty,
      size: item.size || "M",
      color: item.color || "Default",
      image: prod.images?.[0] || "",
    });
  }

  const shipping = subtotal >= 5000 ? 0 : 250;
  const total = subtotal + shipping;

  const orderId = `ord_${Date.now()}`;
  const orderNumber = `SHP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const userId = req.user?.userId || null;

  // Insert order
  await query(
    `INSERT INTO orders (id, order_number, user_id, subtotal, discount, shipping, total, status, payment_status, payment_method, shipping_address, notes)
     VALUES ($1, $2, $3, $4, 0, $5, $6, 'CONFIRMED', 'PENDING', $7, $8, $9)`,
    [
      orderId,
      orderNumber,
      userId,
      subtotal,
      shipping,
      total,
      paymentMethod || "cod",
      JSON.stringify(shippingAddress),
      notes || "",
    ]
  );

  // Insert line items
  for (const v of verifiedItems) {
    const itemId = `item_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    await query(
      `INSERT INTO order_items (id, order_id, product_id, name, price, quantity, size, color, image)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [itemId, orderId, v.productId, v.name, v.price, v.quantity, v.size, v.color, v.image]
    );

    // Decrement stock safely
    await query(
      "UPDATE products SET stock_count = GREATEST(0, stock_count - $1) WHERE id = $2",
      [v.quantity, v.productId]
    );
  }

  res.status(201).json({
    success: true,
    orderId,
    orderNumber,
    total,
    message: "Order placed successfully.",
  });
});

/**
 * GET /api/v1/orders
 * Returns customer orders or all orders if admin.
 */
router.get("/", authenticateToken, async (req: Request, res: Response): Promise<void> => {
  const user = req.user!;
  let result;

  if (user.role === "admin") {
    result = await query<OrderRecord>(
      `SELECT id, order_number, user_id, subtotal, discount, shipping, total, status, payment_status, payment_method, shipping_address, created_at
       FROM orders ORDER BY created_at DESC`
    );
  } else {
    result = await query<OrderRecord>(
      `SELECT id, order_number, user_id, subtotal, discount, shipping, total, status, payment_status, payment_method, shipping_address, created_at
       FROM orders WHERE user_id = $1 ORDER BY created_at DESC`,
      [user.userId]
    );
  }

  res.status(200).json({
    success: true,
    orders: result.rows,
  });
});

/**
 * GET /api/v1/orders/:idOrNumber
 */
router.get("/:idOrNumber", async (req: Request, res: Response): Promise<void> => {
  const param = req.params.idOrNumber;

  const orderRes = await query<OrderRecord>(
    `SELECT id, order_number, user_id, subtotal, discount, shipping, total, status, payment_status, payment_method, shipping_address, notes, created_at
     FROM orders WHERE id = $1 OR order_number = $1`,
    [param]
  );

  const order = orderRes.rows[0];
  if (!order) {
    res.status(404).json({ success: false, error: "Order not found." });
    return;
  }

  const itemsRes = await query(
    "SELECT id, product_id, name, price, quantity, size, color, image FROM order_items WHERE order_id = $1",
    [order.id]
  );

  res.status(200).json({
    success: true,
    order: {
      ...order,
      items: itemsRes.rows,
    },
  });
});

export default router;
