import pino from "pino";
import { getEnv } from "../../config/env.js";

const REDACTED_PATHS = [
  "password",
  "passwordHash",
  "*.password",
  "*.passwordHash",
  "secret",
  "*.secret",
  "token",
  "*.token",
  "apiKey",
  "*.apiKey",
  "authorization",
  "*.authorization",
  "cookie",
  "*.cookie",
  "req.headers.authorization",
  "req.headers.cookie",
  "res.headers['set-cookie']",
  "databaseUrl",
  "*.databaseUrl",
  "DATABASE_URL",
  "OPENAI_API_KEY",
  "extractedText",
  "*.extractedText",
  "documentContent",
  "*.documentContent",
];

let cachedLogger: pino.Logger | null = null;

export function getLogger(): pino.Logger {
  if (!cachedLogger) {
    const env = getEnv();
    cachedLogger = pino({
      name: "briefline-api",
      level: env.nodeEnv === "test" ? "silent" : env.logLevel,
      redact: {
        paths: REDACTED_PATHS,
        censor: "[REDACTED]",
      },
      base: {
        env: env.nodeEnv,
      },
      timestamp: pino.stdTimeFunctions.isoTime,
    });
  }
  return cachedLogger;
}
