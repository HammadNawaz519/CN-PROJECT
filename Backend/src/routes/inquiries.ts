import { Router, Request, Response } from "express";
import { query } from "../db/client";
import { encryptField, decryptField } from "../security/crypto";
import { InquirySchema } from "../security/validation";
import { authenticateToken, requireAdmin } from "../security/middleware";
import { InquiryRecord } from "../types";

const router = Router();

/**
 * POST /api/v1/inquiries
 * Public form submission with >= 3 fields (name, email, subject, message, phone).
 * Encrypts phone number with AES-256-GCM before database insertion.
 */
router.post("/", async (req: Request, res: Response): Promise<void> => {
  const parse = InquirySchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({
      success: false,
      error: parse.error.errors[0]?.message || "Validation failed",
    });
    return;
  }

  const { name, email, subject, message, phone } = parse.data;

  // AES-256-GCM Encrypted at rest
  const encPhone = encryptField(phone.trim());
  const phoneLast4 = phone.trim().slice(-4);

  const result = await query(
    `INSERT INTO inquiries (name, email, subject, message, phone_encrypted, phone_last4, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'new')
     RETURNING id, created_at`,
    [name.trim(), email.trim().toLowerCase(), subject.trim(), message.trim(), encPhone.combined, phoneLast4]
  );

  const created = result.rows[0];

  res.status(201).json({
    success: true,
    id: created.id,
    message: "Inquiry transmitted successfully to client concierge.",
    timestamp: created.created_at,
  });
});

/**
 * GET /api/v1/inquiries
 * Lists stored inquiry records with decrypted sensitive field (Admin only).
 * Demonstrates: authorized decrypted API response vs encrypted database storage.
 */
router.get("/", authenticateToken, requireAdmin, async (_req: Request, res: Response): Promise<void> => {
  const result = await query<InquiryRecord>(
    `SELECT id, name, email, subject, message, phone_encrypted, phone_last4, status, created_at
     FROM inquiries
     ORDER BY created_at DESC`
  );

  const inquiries = result.rows.map((row) => {
    let decryptedPhone = "";
    try {
      decryptedPhone = decryptField(row.phone_encrypted);
    } catch {
      decryptedPhone = "[DECRYPTION_ERROR]";
    }

    return {
      id: row.id,
      name: row.name,
      email: row.email,
      subject: row.subject,
      message: row.message,
      phone: decryptedPhone, // Decrypted for authorized admin
      phone_masked: `***-***-${row.phone_last4 || "0000"}`,
      status: row.status,
      created_at: row.created_at,
    };
  });

  res.status(200).json({
    success: true,
    count: inquiries.length,
    inquiries,
  });
});

/**
 * GET /api/v1/inquiries/:id
 * Retrieve single inquiry record with decrypted phone (Admin only).
 */
router.get("/:id", authenticateToken, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ success: false, error: "Invalid inquiry ID." });
    return;
  }

  const result = await query<InquiryRecord>(
    `SELECT id, name, email, subject, message, phone_encrypted, phone_last4, status, created_at
     FROM inquiries WHERE id = $1`,
    [id]
  );

  const row = result.rows[0];
  if (!row) {
    res.status(404).json({ success: false, error: "Inquiry not found." });
    return;
  }

  let decryptedPhone = "";
  try {
    decryptedPhone = decryptField(row.phone_encrypted);
  } catch {
    decryptedPhone = "[DECRYPTION_ERROR]";
  }

  res.status(200).json({
    success: true,
    inquiry: {
      id: row.id,
      name: row.name,
      email: row.email,
      subject: row.subject,
      message: row.message,
      phone: decryptedPhone,
      phone_encrypted_raw: row.phone_encrypted, // Visible in audit to demonstrate encrypted-at-rest storage
      status: row.status,
      created_at: row.created_at,
    },
  });
});

/**
 * PATCH /api/v1/inquiries/:id
 * Update inquiry status (Admin only).
 */
router.patch("/:id", authenticateToken, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ success: false, error: "Invalid inquiry ID." });
    return;
  }

  const { status } = req.body;
  if (!status || !["new", "in_progress", "resolved", "archived"].includes(status)) {
    res.status(400).json({
      success: false,
      error: "Valid status required (new, in_progress, resolved, archived).",
    });
    return;
  }

  const result = await query(
    "UPDATE inquiries SET status = $1 WHERE id = $2 RETURNING id, status",
    [status, id]
  );

  if (result.rows.length === 0) {
    res.status(404).json({ success: false, error: "Inquiry not found." });
    return;
  }

  res.status(200).json({
    success: true,
    inquiry: result.rows[0],
    message: "Inquiry status updated successfully.",
  });
});

/**
 * DELETE /api/v1/inquiries/:id
 * Delete inquiry (Admin only).
 */
router.delete("/:id", authenticateToken, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ success: false, error: "Invalid inquiry ID." });
    return;
  }

  const result = await query("DELETE FROM inquiries WHERE id = $1 RETURNING id", [id]);

  if (result.rows.length === 0) {
    res.status(404).json({ success: false, error: "Inquiry not found." });
    return;
  }

  res.status(200).json({
    success: true,
    message: "Inquiry deleted successfully.",
  });
});

export default router;
