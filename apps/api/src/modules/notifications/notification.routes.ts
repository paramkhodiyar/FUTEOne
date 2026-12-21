import {
  notificationIdParamSchema,
  updateNotificationReadSchema,
  type ApiSuccessResponse,
  type NotificationRecord,
  type UnreadCount,
} from "@futeone/contracts";
import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { requireCsrf } from "../../middleware/csrf.js";
import { AppError } from "../../middleware/error-handler.js";
import {
  countNotificationsForUser,
  getUnreadNotificationCount,
  listNotificationsForUser,
  markAllNotificationsRead,
  setNotificationReadState,
} from "./notification.repository.js";

const listNotificationsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});

export const notificationRouter = Router();

notificationRouter.get(
  "/notifications",
  authenticate,
  requirePermission("notification:read"),
  async (req, res) => {
    const query = listNotificationsQuerySchema.parse(req.query);
    const [items, total] = await Promise.all([
      listNotificationsForUser(req.tenant!.organisationId, req.auth!.userId, query),
      countNotificationsForUser(req.tenant!.organisationId, req.auth!.userId, query.q),
    ]);
    res.setHeader("X-Total-Count", String(total));
    const payload: ApiSuccessResponse<NotificationRecord[]> = {
      success: true,
      data: items,
    };
    res.status(200).json(payload);
  },
);

notificationRouter.get(
  "/notifications/unread-count",
  authenticate,
  requirePermission("notification:read"),
  async (req, res) => {
    const count = await getUnreadNotificationCount(req.tenant!.organisationId, req.auth!.userId);
    const payload: ApiSuccessResponse<UnreadCount> = {
      success: true,
      data: { count },
    };
    res.status(200).json(payload);
  },
);

notificationRouter.patch(
  "/notifications/:notificationId/read",
  authenticate,
  requireCsrf,
  requirePermission("notification:read"),
  async (req, res) => {
    const { notificationId } = notificationIdParamSchema.parse(req.params);
    const body = updateNotificationReadSchema.parse(req.body ?? {});
    const updated = await setNotificationReadState({
      organisationId: req.tenant!.organisationId,
      userId: req.auth!.userId,
      notificationId,
      read: body.read,
    });
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "Alert not found.");
    }

    const payload: ApiSuccessResponse<NotificationRecord> = {
      success: true,
      data: updated,
    };
    res.status(200).json(payload);
  },
);

notificationRouter.post(
  "/notifications/mark-all-read",
  authenticate,
  requireCsrf,
  requirePermission("notification:read"),
  async (req, res) => {
    const updatedCount = await markAllNotificationsRead(
      req.tenant!.organisationId,
      req.auth!.userId,
    );
    const payload: ApiSuccessResponse<{ updatedCount: number }> = {
      success: true,
      data: { updatedCount },
    };
    res.status(200).json(payload);
  },
);
