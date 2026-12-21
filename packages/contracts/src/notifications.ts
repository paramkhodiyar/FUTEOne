import { z } from "zod";
import { createApiSuccessSchema } from "./api.js";
import { changeListItemSchema } from "./changes.js";
import { projectSummarySchema } from "./projects.js";

export const notificationIdParamSchema = z.object({
  notificationId: z.string().uuid("Invalid notification ID."),
});

export const notificationRecordSchema = z.object({
  id: z.string().uuid(),
  changeId: z.string().uuid(),
  type: z.enum([
    "CHANGE_APPROVED",
    "CHANGE_REJECTED",
    "CHANGE_PENDING_REVIEW",
    "REAPPROVAL_REQUESTED",
  ]),
  title: z.string(),
  body: z.string(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});

export type NotificationRecord = z.infer<typeof notificationRecordSchema>;

export const updateNotificationReadSchema = z.object({
  read: z.boolean().default(true),
});

export type UpdateNotificationReadInput = z.infer<typeof updateNotificationReadSchema>;

export const unreadCountSchema = z.object({
  count: z.number().int().nonnegative(),
});

export type UnreadCount = z.infer<typeof unreadCountSchema>;

export const dashboardSummarySchema = z.object({
  kpis: z.object({
    projectCount: z.number().int().nonnegative(),
    versionCount: z.number().int().nonnegative(),
    pendingReviewCount: z.number().int().nonnegative().nullable(),
    approvedChangeCount: z.number().int().nonnegative(),
    rejectedChangeCount: z.number().int().nonnegative().nullable(),
    unreadAlertCount: z.number().int().nonnegative(),
  }),
  projects: z.array(projectSummarySchema),
  recentChanges: z.array(changeListItemSchema),
  recentAlerts: z.array(notificationRecordSchema),
  aiConfigured: z.boolean(),
});

export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;

export const updateOrganisationSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().max(160).optional(),
  requireDecisionComment: z.boolean().optional(),
});

export type UpdateOrganisationSettingsInput = z.infer<typeof updateOrganisationSettingsSchema>;

export const notificationListResponseSchema = createApiSuccessSchema(
  z.array(notificationRecordSchema),
);
export const unreadCountResponseSchema = createApiSuccessSchema(unreadCountSchema);
export const dashboardSummaryResponseSchema = createApiSuccessSchema(dashboardSummarySchema);
