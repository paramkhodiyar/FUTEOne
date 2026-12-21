import type { ApiSuccessResponse, AuditLogRecord } from "@futeone/contracts";
import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { listAuditLogsByTenant } from "./audit.repository.js";

const auditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const auditRouter = Router();

auditRouter.get("/audit", authenticate, requirePermission("change:approve"), async (req, res) => {
  const { limit } = auditQuerySchema.parse(req.query);
  const logs = await listAuditLogsByTenant(req.tenant!.organisationId, limit);
  const payload: ApiSuccessResponse<AuditLogRecord[]> = {
    success: true,
    data: logs,
  };
  res.status(200).json(payload);
});
