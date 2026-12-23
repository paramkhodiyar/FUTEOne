import { z } from "zod";
import { createApiSuccessSchema } from "./api.js";
import { changeKindSchema, impactTypeSchema, reviewStatusSchema } from "./comparisons.js";
import { departmentSchema } from "./permissions.js";

export const changeIdParamSchema = z.object({
  changeId: z.string().uuid("Invalid change ID."),
});

export const reviewDecisionTypeSchema = z.enum(["APPROVED", "REJECTED"]);
export type ReviewDecisionType = z.infer<typeof reviewDecisionTypeSchema>;

export const changeSortSchema = z.enum([
  "priority",
  "newest",
  "oldest",
  "updated",
  "title_asc",
  "title_desc",
  "project_asc",
]);
export type ChangeSort = z.infer<typeof changeSortSchema>;

export const changeQueueSchema = z.enum(["new", "reapproval"]);
export type ChangeQueue = z.infer<typeof changeQueueSchema>;

export const listChangesQuerySchema = z.object({
  status: reviewStatusSchema.optional(),
  queue: changeQueueSchema.optional(),
  projectId: z.string().uuid("Invalid project ID.").optional(),
  department: departmentSchema.optional(),
  q: z.string().trim().max(120).optional(),
  archived: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  sort: changeSortSchema.default("newest"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});

export const resolveChangeRequestSchema = z.object({
  versionId: z.string().uuid("Invalid document version ID."),
  priority: z.coerce.number().int().min(1).max(3).default(2),
  note: z.string().trim().max(1000).optional(),
});
export type ResolveChangeRequest = z.infer<typeof resolveChangeRequestSchema>;

export const closeChangeRequestSchema = z.object({
  comment: z.string().trim().max(1000).optional(),
});
export type CloseChangeRequest = z.infer<typeof closeChangeRequestSchema>;

export const updateChangePrioritySchema = z.object({
  priority: z.coerce.number().int().min(1).max(3),
});
export type UpdateChangePriorityRequest = z.infer<typeof updateChangePrioritySchema>;

export type ListChangesQuery = z.infer<typeof listChangesQuerySchema>;

export const reviewDecisionRequestSchema = z.object({
  comment: z.string().trim().max(1000).optional(),
});

export type ReviewDecisionRequest = z.infer<typeof reviewDecisionRequestSchema>;

export const reviewDecisionRecordSchema = z.object({
  id: z.string().uuid(),
  changeId: z.string().uuid(),
  reviewerId: z.string().uuid(),
  reviewerName: z.string(),
  reviewerEmail: z.string().email(),
  decision: reviewDecisionTypeSchema,
  comment: z.string().nullable(),
  createdAt: z.string(),
});

export type ReviewDecisionRecord = z.infer<typeof reviewDecisionRecordSchema>;

export const changeListItemSchema = z.object({
  id: z.string().uuid(),
  comparisonId: z.string().uuid(),
  projectId: z.string().uuid(),
  projectName: z.string(),
  oldVersionNumber: z.number().int().positive(),
  newVersionNumber: z.number().int().positive(),
  field: z.string(),
  changeKind: changeKindSchema,
  oldValue: z.string().nullable(),
  newValue: z.string().nullable(),
  evidence: z.object({
    old: z.string(),
    new: z.string(),
  }),
  evidenceVerified: z.boolean(),
  affectedDepartments: z.array(departmentSchema),
  suggestedAction: z.string(),
  impactType: impactTypeSchema,
  reviewStatus: reviewStatusSchema,
  priority: z.number().int().min(1).max(3),
  designerNote: z.string().nullable(),
  resolvedByVersionId: z.string().uuid().nullable(),
  resolvedByVersionNumber: z.number().int().positive().nullable(),
  resolvedAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  latestDecision: reviewDecisionRecordSchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ChangeListItem = z.infer<typeof changeListItemSchema>;

export const changeDetailSchema = changeListItemSchema.extend({
  oldFileName: z.string(),
  newFileName: z.string(),
  decisions: z.array(reviewDecisionRecordSchema),
});

export type ChangeDetail = z.infer<typeof changeDetailSchema>;

export const auditLogRecordSchema = z.object({
  id: z.string().uuid(),
  actorId: z.string().uuid().nullable(),
  actorName: z.string().nullable(),
  eventType: z.string(),
  targetType: z.string(),
  targetReference: z.string(),
  metadata: z.record(z.unknown()),
  createdAt: z.string(),
});

export type AuditLogRecord = z.infer<typeof auditLogRecordSchema>;

export const changeListResponseSchema = createApiSuccessSchema(z.array(changeListItemSchema));
export const changeDetailResponseSchema = createApiSuccessSchema(changeDetailSchema);
export const auditLogListResponseSchema = createApiSuccessSchema(z.array(auditLogRecordSchema));
