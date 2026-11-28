import { Request, Response, NextFunction } from "express";
import { verifyToken, AUTH_COOKIE_NAME } from "./auth";
import { TokenPayload } from "../types";

declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

/**
 * Extracts and verifies JWT from HttpOnly cookie (or Bearer Authorization header for CLI testing).
 */
export function authenticateToken(req: Request, res: Response, next: NextFunction): void {
  // Check HttpOnly cookie first (ITU requirement)
  let token = req.cookies?.[AUTH_COOKIE_NAME];

  // Optional fallback to Bearer header for curl/Postman testing
  if (!token && req.headers.authorization?.startsWith("Bearer ")) {
    token = req.headers.authorization.substring(7);
  }

  if (!token) {
    res.status(401).json({
      success: false,
      error: "Authentication required. No valid session cookie found.",
    });
    return;
  }

  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({
      success: false,
      error: "Invalid or expired session token. Please log in again.",
    });
    return;
  }

  req.user = payload;
  next();
}

/**
 * Enforces admin role check for restricted endpoints.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: "Authentication required.",
    });
    return;
  }

  if (req.user.role !== "admin") {
    res.status(403).json({
      success: false,
      error: "Forbidden. Admin privileges required to access this resource.",
    });
    return;
  }

  next();
}

/**
 * Centralized error handler returning clean JSON format and appropriate status codes.
 */
export function errorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const status = err.statusCode || (err.name === "ZodError" ? 400 : 500);
  const message =
    err.name === "ZodError"
      ? err.errors?.map((e: any) => e.message).join(", ") || "Validation error"
      : err.message || "An unexpected internal server error occurred";

  console.error(`[API ERROR ${status}]`, err);

  res.status(status).json({
    success: false,
    error: message,
  });
}
