import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../../../");
dotenv.config({ path: path.join(REPO_ROOT, ".env"), quiet: true });

const booleanString = z.enum(["true", "false"]).transform((value) => value === "true");

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  ALLOWED_ORIGINS: z.string().default("http://localhost:3000"),
  TRUST_PROXY: booleanString.default("false"),
  DATABASE_URL: z
    .string({ required_error: "DATABASE_URL is required" })
    .min(1, "DATABASE_URL cannot be empty")
    .refine(
      (value) => value.startsWith("postgres://") || value.startsWith("postgresql://"),
      "DATABASE_URL must start with postgres:// or postgresql://",
    ),
  PG_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  PG_SSL: booleanString.default("false"),
  COOKIE_SECURE: booleanString.optional(),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  SESSION_COOKIE_NAME: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{3,40}$/)
    .default("briefline_session"),
  CSRF_COOKIE_NAME: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{3,40}$/)
    .default("briefline_csrf"),
  STORAGE_DIR: z.string().min(1).default("./storage/private"),
  MAX_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .min(1024)
    .max(20 * 1024 * 1024)
    .default(5 * 1024 * 1024),
  MAX_EXTRACTED_TEXT_CHARS: z.coerce.number().int().min(1000).max(500_000).default(100_000),
  AI_PROVIDER: z.enum(["groq", "openai", "custom"]).optional(),
  AI_API_KEY: z.string().trim().min(1).optional(),
  AI_BASE_URL: z.string().url().optional(),
  AI_MODEL: z.string().trim().min(1).optional(),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).optional(),
  GROQ_API_KEY: z.string().trim().min(1).optional(),
  GROQ_MODEL: z.string().trim().min(1).optional(),
  OPENAI_API_KEY: z.string().trim().min(1).optional(),
  OPENAI_MODEL: z.string().trim().min(1).optional(),
  OPENAI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).optional(),
});

export type AiProvider = "groq" | "openai" | "custom";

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
  readonly cookieSecure: boolean;
  readonly sessionTtlHours: number;
  readonly sessionCookieName: string;
  readonly csrfCookieName: string;
  readonly storageDir: string;
  readonly maxUploadBytes: number;
  readonly maxExtractedTextChars: number;
  readonly aiProvider: AiProvider | undefined;
  readonly aiApiKey: string | undefined;
  readonly aiBaseUrl: string | undefined;
  readonly aiModel: string;
  readonly aiTimeoutMs: number;
}

const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
const GROQ_DEFAULT_MODEL = "llama-3.3-70b-versatile";
const OPENAI_DEFAULT_MODEL = "gpt-4o-mini";

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = rawEnvSchema.safeParse(source);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }

  const data = parsed.data;
  const isProduction = data.NODE_ENV === "production";
  const allowedOrigins = data.ALLOWED_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const storageDir = path.isAbsolute(data.STORAGE_DIR)
    ? data.STORAGE_DIR
    : path.resolve(REPO_ROOT, data.STORAGE_DIR);

  let aiProvider: AiProvider | undefined = data.AI_PROVIDER;
  if (!aiProvider) {
    if (data.GROQ_API_KEY) {
      aiProvider = "groq";
    } else if (data.OPENAI_API_KEY) {
      aiProvider = "openai";
    } else if (data.AI_API_KEY && data.AI_BASE_URL) {
      aiProvider = "custom";
    }
  }

  const aiApiKey =
    data.AI_API_KEY ??
    (aiProvider === "groq"
      ? data.GROQ_API_KEY
      : aiProvider === "openai"
        ? data.OPENAI_API_KEY
        : data.GROQ_API_KEY ?? data.OPENAI_API_KEY);

  const aiBaseUrl =
    data.AI_BASE_URL ?? (aiProvider === "groq" ? GROQ_BASE_URL : undefined);

  const aiModel =
    data.AI_MODEL ??
    (aiProvider === "groq"
      ? (data.GROQ_MODEL ?? GROQ_DEFAULT_MODEL)
      : (data.OPENAI_MODEL ?? OPENAI_DEFAULT_MODEL));

  const aiTimeoutMs = data.AI_TIMEOUT_MS ?? data.OPENAI_TIMEOUT_MS ?? 20_000;

  return Object.freeze({
    nodeEnv: data.NODE_ENV,
    isProduction,
    logLevel: data.LOG_LEVEL,
    apiPort: data.API_PORT,
    allowedOrigins: Object.freeze(allowedOrigins),
    trustProxy: data.TRUST_PROXY,
    databaseUrl: data.DATABASE_URL,
    pgPoolMax: data.PG_POOL_MAX,
    pgSsl: data.PG_SSL,
    cookieSecure: data.COOKIE_SECURE ?? isProduction,
    sessionTtlHours: data.SESSION_TTL_HOURS,
    sessionCookieName: data.SESSION_COOKIE_NAME,
    csrfCookieName: data.CSRF_COOKIE_NAME,
    storageDir,
    maxUploadBytes: data.MAX_UPLOAD_BYTES,
    maxExtractedTextChars: data.MAX_EXTRACTED_TEXT_CHARS,
    aiProvider,
    aiApiKey,
    aiBaseUrl,
    aiModel,
    aiTimeoutMs,
  });
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    cachedEnv = loadEnv();
  }
  return cachedEnv;
}

export function resetEnvCacheForTest(): void {
  cachedEnv = null;
}
