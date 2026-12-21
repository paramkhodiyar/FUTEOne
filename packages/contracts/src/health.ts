import { z } from "zod";
import { createApiSuccessSchema } from "./api.js";

export const healthStatusSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  service: z.literal("briefline-api"),
  version: z.string(),
  timestamp: z.string(),
  database: z.enum(["connected", "disconnected"]),
});

export type HealthStatus = z.infer<typeof healthStatusSchema>;

export const healthResponseSchema = createApiSuccessSchema(healthStatusSchema);
export type HealthResponse = z.infer<typeof healthResponseSchema>;
