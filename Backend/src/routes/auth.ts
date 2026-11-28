import { Router, Request, Response } from "express";
import { query } from "../db/client";
import {
  hashPassword,
  verifyPassword,
  signToken,
  getCookieOptions,
  AUTH_COOKIE_NAME,
} from "../security/auth";
import {
  LoginSchema,
  RegisterSchema,
  ChangePasswordSchema,
} from "../security/validation";
import { authenticateToken } from "../security/middleware";
import { UserRecord } from "../types";

const router = Router();

/**
 * POST /api/v1/auth/login
 * Mandatory ITU CN Manual login path.
 * Target for Nginx limit_req zone (5 req/min, burst 3 -> 429).
 */
router.post("/login", async (req: Request, res: Response): Promise<void> => {
  const parse = LoginSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({
      success: false,
      error: parse.error.errors[0]?.message || "Invalid input data",
    });
    return;
  }

  const { email, password } = parse.data;
  const result = await query<UserRecord>(
    "SELECT id, name, email, password_hash, role, created_at, updated_at FROM users WHERE LOWER(email) = LOWER($1)",
    [email.trim()]
  );

  const user = result.rows[0];
  if (!user) {
    res.status(401).json({
      success: false,
      error: "Invalid email or password.",
    });
    return;
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    res.status(401).json({
      success: false,
      error: "Invalid email or password.",
    });
    return;
  }

  // Generate JWT token
  const token = signToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  // Set HttpOnly secure session cookie
  res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions(req));
  // Client marker cookie for frontend hydration
  res.cookie("shopy_client_auth", "1", {
    httpOnly: false,
    secure: req.secure || req.headers["x-forwarded-proto"] === "https",
    sameSite: "lax",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000,
  });

  res.status(200).json({
    success: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
    message: "Authentication successful",
  });
});

/**
 * POST /api/v1/auth/register
 */
router.post("/register", async (req: Request, res: Response): Promise<void> => {
  const parse = RegisterSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({
      success: false,
      error: parse.error.errors[0]?.message || "Invalid input data",
    });
    return;
  }

  const { name, email, password, role } = parse.data;

  // Check existing user
  const existing = await query("SELECT id FROM users WHERE LOWER(email) = LOWER($1)", [
    email.trim(),
  ]);
  if (existing.rows.length > 0) {
    res.status(400).json({
      success: false,
      error: "An account with this email address already exists.",
    });
    return;
  }

  const hashedPassword = await hashPassword(password);
  const userId = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const effectiveRole = role === "admin" ? "admin" : "user";

  await query(
    `INSERT INTO users (id, name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, name.trim(), email.trim().toLowerCase(), hashedPassword, effectiveRole]
  );

  const token = signToken({
    userId,
    email: email.trim().toLowerCase(),
    name: name.trim(),
    role: effectiveRole,
  });

  res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions(req));
  res.cookie("shopy_client_auth", "1", {
    httpOnly: false,
    secure: req.secure || req.headers["x-forwarded-proto"] === "https",
    sameSite: "lax",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000,
  });

  res.status(201).json({
    success: true,
    user: {
      id: userId,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role: effectiveRole,
    },
    message: "Registration completed successfully.",
  });
});

/**
 * POST /api/v1/auth/logout
 */
router.post("/logout", (req: Request, res: Response): void => {
  res.clearCookie(AUTH_COOKIE_NAME, { path: "/" });
  res.clearCookie("shopy_client_auth", { path: "/" });
  res.status(200).json({
    success: true,
    message: "Logged out successfully.",
  });
});

/**
 * GET /api/v1/auth/me
 * Mandatory endpoint: Returns current authenticated user and role.
 */
router.get("/me", (req: Request, res: Response): void => {
  const token = req.cookies?.[AUTH_COOKIE_NAME] ||
    (req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.substring(7)
      : null);

  if (!token) {
    res.status(200).json({ user: null });
    return;
  }

  const { verifyToken } = require("../security/auth");
  const payload = verifyToken(token);
  if (!payload) {
    res.clearCookie(AUTH_COOKIE_NAME, { path: "/" });
    res.clearCookie("shopy_client_auth", { path: "/" });
    res.status(200).json({ user: null });
    return;
  }

  res.status(200).json({
    user: {
      id: payload.userId,
      name: payload.name,
      email: payload.email,
      role: payload.role,
    },
  });
});

/**
 * POST /api/v1/auth/change-password
 * Mandatory Part 1 application requirement.
 */
router.post("/change-password", authenticateToken, async (req: Request, res: Response): Promise<void> => {
  const parse = ChangePasswordSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({
      success: false,
      error: parse.error.errors[0]?.message || "Invalid input data",
    });
    return;
  }

  const { currentPassword, newPassword } = parse.data;
  const userId = req.user!.userId;

  const result = await query<UserRecord>(
    "SELECT id, password_hash FROM users WHERE id = $1",
    [userId]
  );
  const user = result.rows[0];

  if (!user) {
    res.status(404).json({ success: false, error: "User not found." });
    return;
  }

  const valid = await verifyPassword(currentPassword, user.password_hash);
  if (!valid) {
    res.status(400).json({
      success: false,
      error: "Current password does not match.",
    });
    return;
  }

  const newHash = await hashPassword(newPassword);
  await query(
    "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2",
    [newHash, userId]
  );

  res.status(200).json({
    success: true,
    message: "Password updated successfully.",
  });
});

export default router;
