import {
  getDepartmentForRole,
  hasPermission,
  type ApiSuccessResponse,
  type DashboardSummary,
} from "@futeone/contracts";
import { Router } from "express";
import { getDatabasePool } from "../../infrastructure/database/pool.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { getAuthorizedChanges } from "../changes/change.service.js";
import { getAiStatus } from "../comparisons/comparison.service.js";
import {
  getUnreadNotificationCount,
  listNotificationsForUser,
} from "../notifications/notification.repository.js";
import { listProjectsByTenant } from "../projects/project.repository.js";

export const dashboardRouter = Router();

dashboardRouter.get(
  "/dashboard",
  authenticate,
  requirePermission("project:read"),
  async (req, res) => {
    const organisationId = req.tenant!.organisationId;
    const userId = req.auth!.userId;
    const role = req.auth!.role;
    const canReadPending = hasPermission(role, "change:read_pending");
    const department = !canReadPending ? (getDepartmentForRole(role) ?? null) : null;

    const [projects, recentChanges, recentAlerts, unreadAlertCount, countsResult] =
      await Promise.all([
        listProjectsByTenant(organisationId),
        getAuthorizedChanges({
          organisationId,
          role,
          query: { limit: 6, offset: 0, sort: "updated" },
        }),
        listNotificationsForUser(organisationId, userId, 5),
        getUnreadNotificationCount(organisationId, userId),
        getDatabasePool().query<{
          pending_count: string;
          approved_count: string;
          rejected_count: string;
          version_count: string;
        }>(
          `SELECT
             (SELECT COUNT(*)::text FROM detected_changes
              WHERE organisation_id = $1 AND review_status = 'PENDING') AS pending_count,
             (SELECT COUNT(*)::text FROM detected_changes
              WHERE organisation_id = $1
                AND review_status = 'APPROVED'
                AND ($2::text IS NULL OR $2 = ANY(affected_departments))) AS approved_count,
             (SELECT COUNT(*)::text FROM detected_changes
              WHERE organisation_id = $1 AND review_status = 'REJECTED') AS rejected_count,
             (SELECT COUNT(*)::text FROM document_versions
              WHERE organisation_id = $1) AS version_count`,
          [organisationId, department],
        ),
      ]);

    const counts = countsResult.rows[0]!;
    const summary: DashboardSummary = {
      kpis: {
        projectCount: projects.length,
        versionCount: Number(counts.version_count),
        pendingReviewCount: canReadPending ? Number(counts.pending_count) : null,
        approvedChangeCount: Number(counts.approved_count),
        rejectedChangeCount: canReadPending ? Number(counts.rejected_count) : null,
        unreadAlertCount,
      },
      projects: projects.slice(0, 6),
      recentChanges,
      recentAlerts,
      aiConfigured: getAiStatus().configured,
    };

    const payload: ApiSuccessResponse<DashboardSummary> = {
      success: true,
      data: summary,
    };
    res.status(200).json(payload);
  },
);
