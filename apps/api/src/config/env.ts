import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load repo-root `.env` when present without overriding existing process env vars.
dotenv.config({ path: path.resolve(__dirname, "../../../../.env"), quiet: true });

const booleanString = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  ALLOWED_ORIGINS: z.string().default("http://localhost:3000"),
  TRUST_PROXY: booleanString,
  DATABASE_URL: z
    .string({ required_error: "DATABASE_URL is required" })
    .min(1, "DATABASE_URL cannot be empty")
    .refine(
      (value) => value.startsWith("postgres://") || value.startsWith("postgresql://"),
      "DATABASE_URL must start with postgres:// or postgresql://",
    ),
  PG_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  PG_SSL: booleanString,
});

export interface AppEnv {
  readonly nodeEnv: "development" | "test" | "production";
  readonly isProduction: boolean;
  readonly logLevel: "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";
  readonly apiPort: number;
  readonly allowedOrigins: readonly string[];
  readonly trustProxy: boolean;
  readonly databaseUrl: string;
  readonly pgPoolMax: number;
  readonly pgSsl: boolean;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = rawEnvSchema.safeParse(source);

  if (!parsed.success) {
    // Report only field names and schema messages — never print raw env values.
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }

  const data = parsed.data;
  const allowedOrigins = data.ALLOWED_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return Object.freeze({
    nodeEnv: data.NODE_ENV,
    isProduction: data.NODE_ENV === "production",
    logLevel: data.LOG_LEVEL,
    apiPort: data.API_PORT,
    allowedOrigins: Object.freeze(allowedOrigins),
    trustProxy: data.TRUST_PROXY,
    databaseUrl: data.DATABASE_URL,
    pgPoolMax: data.PG_POOL_MAX,
    pgSsl: data.PG_SSL,
  });
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    cachedEnv = loadEnv();
  }
  return cachedEnv;
}
