import dotenv from "dotenv";
dotenv.config();

import express, { Request, Response } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";

import healthRoutes from "./routes/health";
import authRoutes from "./routes/auth";
import inquiriesRoutes from "./routes/inquiries";
import productsRoutes from "./routes/products";
import categoriesRoutes from "./routes/categories";
import ordersRoutes from "./routes/orders";
import adminRoutes from "./routes/admin";
import settingsRoutes from "./routes/settings";
import legacyAdminRoutes from "./routes/legacy-admin";
import legacyStorefrontRoutes from "./routes/legacy-storefront";
import { errorHandler } from "./security/middleware";

const app = express();
const PORT = parseInt(process.env.PORT || "8000", 10);
const HOST = process.env.HOST || "0.0.0.0";

/**
 * Trust proxy headers from Nginx reverse proxy (VM1 -> VM2).
 * Ensures req.secure and req.headers['x-forwarded-proto'] are trusted,
 * allowing Secure cookie flags to be issued correctly over TLS.
 */
app.set("trust proxy", true);

// Security Headers
app.use(
  helmet({
    contentSecurityPolicy: false, // Managed by Nginx or static frontend
    crossOriginEmbedderPolicy: false,
  })
);

// CORS configuration (Primarily for development; behind Nginx same-origin applies)
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);
      return callback(null, true);
    },
    credentials: true,
  })
);

// Request parsing
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true, limit: "5mb" }));
app.use(cookieParser());

// Request logging middleware
app.use((req: Request, res: Response, next) => {
  const start = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - start;
    const clientIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress;
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms - ${clientIp}`
    );
  });
  next();
});

// Versioned REST API routes under /api/v1/
app.use("/api/v1", healthRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/inquiries", inquiriesRoutes);
app.use("/api/v1/products", productsRoutes);
app.use("/api/v1/categories", categoriesRoutes);
app.use("/api/v1/orders", ordersRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1", settingsRoutes);
app.use("/api/v1", legacyStorefrontRoutes);

// Compatibility endpoints used by the existing storefront/admin UI. In WSL
// dev Next.js rewrites /api/* here; Nginx forwards the same paths in deployment.
app.use("/api", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/inquiries", inquiriesRoutes);
app.use("/api/products", productsRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/orders", ordersRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/admin", legacyAdminRoutes);
app.use("/api", legacyStorefrontRoutes);
app.use("/api", settingsRoutes);

// Root fallback / health probe
app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({
    service: "SHOPY Computer Networks Backend REST API",
    status: "online",
    version: "1.0.0",
    docs: "/api/v1/health",
  });
});

// 404 handler for undefined API routes
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: `Endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handling middleware
app.use(errorHandler);

// Start server
if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`=======================================================`);
    console.log(`  SHOPY Backend REST API - ITU CN Lab`);
    console.log(`  Listening on http://${HOST}:${PORT}`);
    console.log(`  Health Check: http://${HOST}:${PORT}/api/v1/health`);
    console.log(`  Environment: ${process.env.NODE_ENV || "development"}`);
    console.log(`=======================================================`);
  });
}

export default app;
