import { Router } from "express";
import { healthRouter } from "./health.routes.js";

/**
 * Central `/api/v1` route registry.
 * Feature modules register routes here as phases are implemented.
 */
export function createApiRouter(): Router {
  const router = Router();
  router.use(healthRouter);
  return router;
}
