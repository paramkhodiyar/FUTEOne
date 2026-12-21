import { Router } from "express";
import { authRouter } from "../modules/auth/auth.routes.js";
import { organisationRouter } from "../modules/organisations/organisation.routes.js";
import { healthRouter } from "./health.routes.js";

/**
 * Central `/api/v1` route registry.
 * Feature modules register routes here as phases are implemented.
 */
export function createApiRouter(): Router {
  const router = Router();
  router.use(healthRouter);
  router.use(authRouter);
  router.use(organisationRouter);
  return router;
}
