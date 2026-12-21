import { z } from "zod";
import { createApiSuccessSchema } from "./api.js";
import { permissionSchema, userRoleSchema } from "./permissions.js";

export const organisationSettingsSchema = z
  .object({
    brandColor: z.string().optional(),
    tagline: z.string().optional(),
    requireDecisionComment: z.boolean().optional(),
  })
  .passthrough();

export type OrganisationSettings = z.infer<typeof organisationSettingsSchema>;

export const organisationSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  settings: organisationSettingsSchema,
});

export type OrganisationSummary = z.infer<typeof organisationSchema>;

export const authUserSchema = z.object({
  id: z.string().uuid(),
  organisationId: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string(),
  role: userRoleSchema,
});

export type AuthUser = z.infer<typeof authUserSchema>;

export const authSessionInfoSchema = z.object({
  user: authUserSchema,
  organisation: organisationSchema,
  permissions: z.array(permissionSchema),
});

export type AuthSessionInfo = z.infer<typeof authSessionInfoSchema>;

export const loginRequestSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(254),
  password: z.string().min(1, "Password is required.").max(200),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const demoAccountSchema = z.object({
  email: z.string().email(),
  displayName: z.string(),
  orgName: z.string(),
  role: userRoleSchema,
  password: z.string(),
});

export type DemoAccount = z.infer<typeof demoAccountSchema>;

export const authSessionResponseSchema = createApiSuccessSchema(authSessionInfoSchema);
export const organisationResponseSchema = createApiSuccessSchema(organisationSchema);
export const demoAccountsResponseSchema = createApiSuccessSchema(z.array(demoAccountSchema));
