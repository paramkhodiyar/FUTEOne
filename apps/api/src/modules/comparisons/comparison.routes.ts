import {
  comparisonIdParamSchema,
  createComparisonSchema,
  hasPermission,
  manualChangesSubmissionSchema,
  projectIdParamSchema,
  type AiStatus,
  type ApiSuccessResponse,
  type ComparisonDetail,
  type ComparisonSummary,
} from "@futeone/contracts";
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { requireCsrf } from "../../middleware/csrf.js";
import { comparisonRateLimiter } from "../../middleware/rate-limit.js";
import {
  getAiStatus,
  getComparisonDetail,
  getProjectComparisons,
  retryComparison,
  startComparison,
  submitManualComparisonChanges,
} from "./comparison.service.js";

export const comparisonRouter = Router();

comparisonRouter.get("/ai/status", authenticate, (_req, res) => {
  const payload: ApiSuccessResponse<AiStatus> = {
    success: true,
    data: getAiStatus(),
  };
  res.status(200).json(payload);
});

comparisonRouter.post(
  "/comparisons",
  authenticate,
  requireCsrf,
  requirePermission("comparison:create"),
  comparisonRateLimiter,
  async (req, res) => {
    const input = createComparisonSchema.parse(req.body);
    const { comparison, reused } = await startComparison({
      organisationId: req.tenant!.organisationId,
      projectId: input.projectId,
      oldVersionId: input.oldVersionId,
      newVersionId: input.newVersionId,
      createdById: req.auth!.userId,
      requestId: req.requestId,
    });

    const payload: ApiSuccessResponse<ComparisonDetail> = {
      success: true,
      data: comparison,
    };
    res.status(reused ? 200 : 201).json(payload);
  },
);

comparisonRouter.post(
  "/comparisons/:comparisonId/retry",
  authenticate,
  requireCsrf,
  requirePermission("comparison:create"),
  comparisonRateLimiter,
  async (req, res) => {
    const { comparisonId } = comparisonIdParamSchema.parse(req.params);
    const comparison = await retryComparison({
      organisationId: req.tenant!.organisationId,
      comparisonId,
      requestId: req.requestId,
    });

    const payload: ApiSuccessResponse<ComparisonDetail> = {
      success: true,
      data: comparison,
    };
    res.status(200).json(payload);
  },
);

comparisonRouter.post(
  "/comparisons/:comparisonId/manual-changes",
  authenticate,
  requireCsrf,
  requirePermission("comparison:create"),
  async (req, res) => {
    const { comparisonId } = comparisonIdParamSchema.parse(req.params);
    const input = manualChangesSubmissionSchema.parse(req.body);
    const comparison = await submitManualComparisonChanges({
      organisationId: req.tenant!.organisationId,
      comparisonId,
      input,
      requestId: req.requestId,
    });

    const payload: ApiSuccessResponse<ComparisonDetail> = {
      success: true,
      data: comparison,
    };
    res.status(200).json(payload);
  },
);

comparisonRouter.get(
  "/comparisons/:comparisonId",
  authenticate,
  requirePermission("project:read"),
  async (req, res) => {
    const { comparisonId } = comparisonIdParamSchema.parse(req.params);
    const approvedOnly = !hasPermission(req.auth!.role, "change:read_pending");
    const comparison = await getComparisonDetail(
      req.tenant!.organisationId,
      comparisonId,
      approvedOnly,
    );

    const payload: ApiSuccessResponse<ComparisonDetail> = {
      success: true,
      data: comparison,
    };
    res.status(200).json(payload);
  },
);

comparisonRouter.get(
  "/projects/:projectId/comparisons",
  authenticate,
  requirePermission("project:read"),
  async (req, res) => {
    const { projectId } = projectIdParamSchema.parse(req.params);
    const approvedOnly = !hasPermission(req.auth!.role, "change:read_pending");
    const comparisons = await getProjectComparisons(
      req.tenant!.organisationId,
      projectId,
      approvedOnly,
    );

    const payload: ApiSuccessResponse<ComparisonSummary[]> = {
      success: true,
      data: comparisons,
    };
    res.status(200).json(payload);
  },
);
