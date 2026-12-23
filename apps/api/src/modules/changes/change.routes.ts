import {
  changeIdParamSchema,
  closeChangeRequestSchema,
  listChangesQuerySchema,
  resolveChangeRequestSchema,
  reviewDecisionRequestSchema,
  updateChangePrioritySchema,
  type ApiSuccessResponse,
  type ChangeDetail,
  type ChangeListItem,
} from "@futeone/contracts";
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { requireCsrf } from "../../middleware/csrf.js";
import { approvalRateLimiter } from "../../middleware/rate-limit.js";
import {
  closeRejectedChange,
  formatChangesCsv,
  getAuthorizedChangeDetail,
  getAuthorizedChangesWithCount,
  resolveRejectedChange,
  submitChangeDecision,
  updateChangePriority,
} from "./change.service.js";

export const changeRouter = Router();

changeRouter.get(
  "/changes",
  authenticate,
  requirePermission("change:read_approved"),
  async (req, res) => {
    const query = listChangesQuerySchema.parse(req.query);
    const { items, total } = await getAuthorizedChangesWithCount({
      organisationId: req.tenant!.organisationId,
      role: req.auth!.role,
      query,
    });

    res.setHeader("X-Total-Count", String(total));
    const payload: ApiSuccessResponse<ChangeListItem[]> = {
      success: true,
      data: items,
    };
    res.status(200).json(payload);
  },
);

changeRouter.get(
  "/changes/export",
  authenticate,
  requirePermission("change:read_approved"),
  async (req, res) => {
    const query = listChangesQuerySchema.parse({
      ...req.query,
      limit: 100,
      offset: 0,
    });
    const { items } = await getAuthorizedChangesWithCount({
      organisationId: req.tenant!.organisationId,
      role: req.auth!.role,
      query,
    });

    const dateStamp = new Date().toISOString().slice(0, 10);
    const csv = formatChangesCsv(items);

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="futeone-changes-${dateStamp}.csv"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(csv);
  },
);

changeRouter.get(
  "/changes/:changeId",
  authenticate,
  requirePermission("change:read_approved"),
  async (req, res) => {
    const { changeId } = changeIdParamSchema.parse(req.params);
    const detail = await getAuthorizedChangeDetail({
      organisationId: req.tenant!.organisationId,
      role: req.auth!.role,
      changeId,
    });

    const payload: ApiSuccessResponse<ChangeDetail> = {
      success: true,
      data: detail,
    };
    res.status(200).json(payload);
  },
);

changeRouter.post(
  "/changes/:changeId/approve",
  authenticate,
  requireCsrf,
  requirePermission("change:approve"),
  approvalRateLimiter,
  async (req, res) => {
    const { changeId } = changeIdParamSchema.parse(req.params);
    const body = reviewDecisionRequestSchema.parse(req.body ?? {});
    const updated = await submitChangeDecision({
      organisationId: req.tenant!.organisationId,
      changeId,
      reviewerId: req.auth!.userId,
      reviewerRole: req.auth!.role,
      decision: "APPROVED",
      comment: body.comment,
      requestId: req.requestId,
    });

    const payload: ApiSuccessResponse<ChangeDetail> = {
      success: true,
      data: updated,
    };
    res.status(200).json(payload);
  },
);

changeRouter.post(
  "/changes/:changeId/reject",
  authenticate,
  requireCsrf,
  requirePermission("change:reject"),
  approvalRateLimiter,
  async (req, res) => {
    const { changeId } = changeIdParamSchema.parse(req.params);
    const body = reviewDecisionRequestSchema.parse(req.body ?? {});
    const updated = await submitChangeDecision({
      organisationId: req.tenant!.organisationId,
      changeId,
      reviewerId: req.auth!.userId,
      reviewerRole: req.auth!.role,
      decision: "REJECTED",
      comment: body.comment,
      requestId: req.requestId,
    });

    const payload: ApiSuccessResponse<ChangeDetail> = {
      success: true,
      data: updated,
    };
    res.status(200).json(payload);
  },
);

changeRouter.post(
  "/changes/:changeId/resolve",
  authenticate,
  requireCsrf,
  requirePermission("document:upload"),
  async (req, res) => {
    const { changeId } = changeIdParamSchema.parse(req.params);
    const body = resolveChangeRequestSchema.parse(req.body);
    const updated = await resolveRejectedChange({
      organisationId: req.tenant!.organisationId,
      changeId,
      versionId: body.versionId,
      priority: body.priority,
      note: body.note,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      requestId: req.requestId,
    });

    const payload: ApiSuccessResponse<ChangeDetail> = {
      success: true,
      data: updated,
    };
    res.status(200).json(payload);
  },
);

changeRouter.post(
  "/changes/:changeId/close",
  authenticate,
  requireCsrf,
  requirePermission("change:approve"),
  approvalRateLimiter,
  async (req, res) => {
    const { changeId } = changeIdParamSchema.parse(req.params);
    const body = closeChangeRequestSchema.parse(req.body ?? {});
    const updated = await closeRejectedChange({
      organisationId: req.tenant!.organisationId,
      changeId,
      reviewerId: req.auth!.userId,
      reviewerRole: req.auth!.role,
      comment: body.comment,
      requestId: req.requestId,
    });

    const payload: ApiSuccessResponse<ChangeDetail> = {
      success: true,
      data: updated,
    };
    res.status(200).json(payload);
  },
);

changeRouter.patch(
  "/changes/:changeId/priority",
  authenticate,
  requireCsrf,
  requirePermission("document:upload"),
  async (req, res) => {
    const { changeId } = changeIdParamSchema.parse(req.params);
    const body = updateChangePrioritySchema.parse(req.body);
    const updated = await updateChangePriority({
      organisationId: req.tenant!.organisationId,
      changeId,
      priority: body.priority,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      requestId: req.requestId,
    });

    const payload: ApiSuccessResponse<ChangeDetail> = {
      success: true,
      data: updated,
    };
    res.status(200).json(payload);
  },
);
