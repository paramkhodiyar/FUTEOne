import { z } from "zod";
import { createApiSuccessSchema } from "./api.js";

export const projectIdParamSchema = z.object({
  projectId: z.string().uuid("Invalid project ID."),
});

export const versionIdParamSchema = z.object({
  projectId: z.string().uuid("Invalid project ID."),
  versionId: z.string().uuid("Invalid document version ID."),
});

export const listProjectsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});

export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, "Project name is required.").max(120),
  description: z.string().trim().max(500).optional(),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const projectSummarySchema = z.object({
  id: z.string().uuid(),
  organisationId: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  latestVersionNumber: z.number().int().nonnegative(),
  versionCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ProjectSummary = z.infer<typeof projectSummarySchema>;

export const documentVersionSummarySchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  versionNumber: z.number().int().positive(),
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().positive(),
  sha256: z.string(),
  textLength: z.number().int().nonnegative(),
  uploadedBy: z.object({
    id: z.string().uuid(),
    displayName: z.string(),
    email: z.string().email(),
  }),
  createdAt: z.string(),
});

export type DocumentVersionSummary = z.infer<typeof documentVersionSummarySchema>;

export const documentVersionDetailSchema = documentVersionSummarySchema.extend({
  extractedText: z.string(),
});

export type DocumentVersionDetail = z.infer<typeof documentVersionDetailSchema>;

export const projectListResponseSchema = createApiSuccessSchema(z.array(projectSummarySchema));
export const projectDetailResponseSchema = createApiSuccessSchema(projectSummarySchema);
export const documentVersionListResponseSchema = createApiSuccessSchema(
  z.array(documentVersionSummarySchema),
);
export const documentVersionDetailResponseSchema = createApiSuccessSchema(
  documentVersionDetailSchema,
);
