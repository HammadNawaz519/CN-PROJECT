import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Request, CookieOptions } from "express";
import { TokenPayload } from "../types";

const SALT_ROUNDS = 12;
export const AUTH_COOKIE_NAME = "shopy_session_id";

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("FATAL: JWT_SECRET environment variable is missing or too short in production.");
  }
  return "shopy_dev_jwt_secret_key_minimum_32_chars_long_itu_cn_lab";
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(payload: Omit<TokenPayload, "iat" | "exp">, expiresIn: string = "24h"): string {
  const secret = getJwtSecret();
  return jwt.sign(payload, secret, { expiresIn: (process.env.JWT_EXPIRES_IN || expiresIn) as jwt.SignOptions["expiresIn"] });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const secret = getJwtSecret();
    return jwt.verify(token, secret) as TokenPayload;
  } catch {
    return null;
  }
}

/**
 * Returns security-hardened cookie flags according to ITU CN Manual:
 * - HttpOnly: Prevent XSS / JavaScript extraction
 * - Secure: Sent exclusively over TLS/HTTPS (honoring X-Forwarded-Proto)
 * - SameSite: Strict or Lax to prevent CSRF attacks
 */
export function getCookieOptions(req: Request): CookieOptions {
  const isHttps =
    req.secure ||
    req.headers["x-forwarded-proto"] === "https" ||
    process.env.NODE_ENV === "production";

  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
  };
}
