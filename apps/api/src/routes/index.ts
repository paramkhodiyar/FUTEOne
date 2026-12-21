import { Router } from "express";
import { auditRouter } from "../modules/audit/audit.routes.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { changeRouter } from "../modules/changes/change.routes.js";
import { comparisonRouter } from "../modules/comparisons/comparison.routes.js";
import { dashboardRouter } from "../modules/dashboard/dashboard.routes.js";
import { documentRouter } from "../modules/documents/document.routes.js";
import { notificationRouter } from "../modules/notifications/notification.routes.js";
import { organisationRouter } from "../modules/organisations/organisation.routes.js";
import { projectRouter } from "../modules/projects/project.routes.js";
import { healthRouter } from "./health.routes.js";

export function createApiRouter(): Router {
  const router = Router();
  router.use(healthRouter);
  router.use(authRouter);
  router.use(organisationRouter);
  router.use(dashboardRouter);
  router.use(projectRouter);
  router.use(documentRouter);
  router.use(comparisonRouter);
  router.use(changeRouter);
  router.use(notificationRouter);
  router.use(auditRouter);
  return router;
}
