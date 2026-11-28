import { Router, Request, Response } from "express";
import os from "os";
import { isDatabaseReachable } from "../db/client";

const router = Router();

function getNetworkIp(): string {
  if (process.env.LAB_IP) {
    return process.env.LAB_IP;
  }

  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    const list = ifaces[name];
    if (!list) continue;
    for (const iface of list) {
      // Pick non-internal IPv4 address
      if (iface.family === "IPv4" && !iface.internal) {
        return iface.address;
      }
    }
  }
  return "127.0.0.1";
}

/**
 * GET /api/v1/health
 * Mandatory ITU CN Manual Endpoint.
 * Returns: backend hostname, network IP address, and PostgreSQL reachability status.
 */
router.get("/health", async (req: Request, res: Response) => {
  try {
    const dbReachable = await isDatabaseReachable();
    const hostname = os.hostname();
    const ip = getNetworkIp();

    res.status(200).json({
      status: "ok",
      hostname,
      ip,
      db_reachable: dbReachable,
      service: "shopy-backend-api",
      version: "1.0.0",
      tier: "backend",
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(500).json({
      status: "error",
      hostname: os.hostname(),
      ip: getNetworkIp(),
      db_reachable: false,
      error: err.message,
    });
  }
});

export default router;
