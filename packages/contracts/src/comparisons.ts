import { z } from "zod";
import { createApiSuccessSchema } from "./api.js";
import { departmentSchema } from "./permissions.js";

export const comparisonStatusSchema = z.enum(["PENDING", "PROCESSING", "COMPLETED", "FAILED"]);
export type ComparisonStatus = z.infer<typeof comparisonStatusSchema>;

export const impactTypeSchema = z.enum(["EXPLICIT", "INFERRED"]);
export type ImpactType = z.infer<typeof impactTypeSchema>;

export const changeKindSchema = z.enum(["ADDED", "REMOVED", "MODIFIED"]);
export type ChangeKind = z.infer<typeof changeKindSchema>;

export const reviewStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED"]);
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;

export const comparisonIdParamSchema = z.object({
  comparisonId: z.string().uuid("Invalid comparison ID."),
});

export const createComparisonSchema = z
  .object({
    projectId: z.string().uuid("Invalid project ID."),
    oldVersionId: z.string().uuid("Invalid old version ID."),
    newVersionId: z.string().uuid("Invalid new version ID."),
  })
  .refine((data) => data.oldVersionId !== data.newVersionId, {
    message: "Choose two different document versions to compare.",
    path: ["newVersionId"],
  });

export type CreateComparisonInput = z.infer<typeof createComparisonSchema>;

export const aiDetectedChangeSchema = z.object({
  field: z.string().trim().min(1).max(120),
  changeKind: changeKindSchema,
  oldValue: z.string().trim().max(500).nullable(),
  newValue: z.string().trim().max(500).nullable(),
  evidence: z.object({
    old: z.string().trim().max(1000),
    new: z.string().trim().max(1000),
  }),
  affectedDepartments: z.array(departmentSchema).min(1).max(3),
  suggestedAction: z.string().trim().min(1).max(400),
  impactType: impactTypeSchema,
});

export type AiDetectedChange = z.infer<typeof aiDetectedChangeSchema>;

export const aiComparisonOutputSchema = z.object({
  summary: z.string().trim().min(1).max(600),
  changes: z.array(aiDetectedChangeSchema).max(50),
});

export type AiComparisonOutput = z.infer<typeof aiComparisonOutputSchema>;

export const diffLineSchema = z.object({
  type: z.enum(["unchanged", "added", "removed"]),
  value: z.string(),
});

export type DiffLine = z.infer<typeof diffLineSchema>;

export const detectedChangeRecordSchema = aiDetectedChangeSchema.extend({
  id: z.string().uuid(),
  comparisonId: z.string().uuid(),
  projectId: z.string().uuid(),
  reviewStatus: reviewStatusSchema,
  evidenceVerified: z.boolean(),
  createdAt: z.string(),
});

export type DetectedChangeRecord = z.infer<typeof detectedChangeRecordSchema>;

export const comparisonSummarySchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  oldVersionId: z.string().uuid(),
  newVersionId: z.string().uuid(),
  oldVersionNumber: z.number().int().positive(),
  newVersionNumber: z.number().int().positive(),
  status: comparisonStatusSchema,
  summary: z.string().nullable(),
  aiModel: z.string().nullable(),
  errorCode: z.string().nullable(),
  errorMessage: z.string().nullable(),
  attemptCount: z.number().int().nonnegative(),
  changeCount: z.number().int().nonnegative(),
  createdById: z.string().uuid(),
  createdByName: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.string().nullable(),
});

export type ComparisonSummary = z.infer<typeof comparisonSummarySchema>;

export const comparisonDetailSchema = comparisonSummarySchema.extend({
  diffLines: z.array(diffLineSchema),
  changes: z.array(detectedChangeRecordSchema),
  oldVersion: z.object({
    id: z.string().uuid(),
    versionNumber: z.number().int().positive(),
    fileName: z.string(),
    extractedText: z.string(),
  }),
  newVersion: z.object({
    id: z.string().uuid(),
    versionNumber: z.number().int().positive(),
    fileName: z.string(),
    extractedText: z.string(),
  }),
});

export type ComparisonDetail = z.infer<typeof comparisonDetailSchema>;

export const manualChangesSubmissionSchema = z.object({
  summary: z.string().trim().min(1).max(600).optional(),
  changes: z.array(aiDetectedChangeSchema).min(1).max(50),
});

export type ManualChangesSubmission = z.infer<typeof manualChangesSubmissionSchema>;

export const aiStatusSchema = z.object({
  configured: z.boolean(),
  provider: z.enum(["groq", "openai", "custom"]).nullable(),
  model: z.string().nullable(),
  manualFallbackAvailable: z.literal(true),
});

export type AiStatus = z.infer<typeof aiStatusSchema>;

export const comparisonListResponseSchema = createApiSuccessSchema(
  z.array(comparisonSummarySchema),
);
export const comparisonDetailResponseSchema = createApiSuccessSchema(comparisonDetailSchema);
export const aiStatusResponseSchema = createApiSuccessSchema(aiStatusSchema);
