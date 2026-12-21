import type { HealthResponse } from "@briefline/contracts";
import { Router } from "express";
import { checkDatabaseConnection } from "../infrastructure/database/pool.js";

export const healthRouter = Router();

healthRouter.get("/health", async (_req, res) => {
  const dbConnected = await checkDatabaseConnection();
  const payload: HealthResponse = {
    success: true,
    data: {
      status: dbConnected ? "ok" : "degraded",
      service: "briefline-api",
      version: "0.1.0",
      timestamp: new Date().toISOString(),
      database: dbConnected ? "connected" : "disconnected",
    },
  };

  res.status(dbConnected ? 200 : 503).json(payload);
});
