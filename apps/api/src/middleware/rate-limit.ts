import type { Request, RequestHandler } from "express";
import { getEnv } from "../config/env.js";
import { AppError } from "./error-handler.js";

interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimitOptions {
  name: string;
  windowMs: number;
  maxRequests: number;
  keyGenerator?: (req: Request) => string;
  message?: string;
}

export function createRateLimiter(options: RateLimitOptions): RequestHandler {
  const buckets = new Map<string, Bucket>();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }, options.windowMs);
  cleanup.unref();

  return (req, res, next) => {
    if (getEnv().nodeEnv === "test" && req.header("x-test-enable-rate-limit") !== "true") {
      next();
      return;
    }

    const now = Date.now();
    const rawKey = options.keyGenerator
      ? options.keyGenerator(req)
      : (req.ip ?? req.socket.remoteAddress ?? "unknown");
    const bucketKey = `${options.name}:${rawKey}`;

    let bucket = buckets.get(bucketKey);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(bucketKey, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, options.maxRequests - bucket.count);
    res.setHeader("X-RateLimit-Limit", String(options.maxRequests));
    res.setHeader("X-RateLimit-Remaining", String(remaining));

    if (bucket.count > options.maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSeconds));
      next(
        new AppError(
          429,
          "RATE_LIMITED",
          options.message ?? "Too many requests. Please wait a moment and try again.",
        ),
      );
      return;
    }

    next();
  };
}

const tenantUserKey = (req: Request) =>
  req.auth && req.tenant
    ? `${req.tenant.organisationId}:${req.auth.userId}`
    : (req.ip ?? "unknown");

export const loginRateLimiter = createRateLimiter({
  name: "auth-login",
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: "Too many sign-in attempts. Please wait a few minutes and try again.",
});

export const uploadRateLimiter = createRateLimiter({
  name: "document-upload",
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  keyGenerator: tenantUserKey,
  message: "Upload limit reached. Please wait before uploading more files.",
});

export const comparisonRateLimiter = createRateLimiter({
  name: "ai-comparison",
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  keyGenerator: tenantUserKey,
  message: "Analysis limit reached. Please wait a moment before running another comparison.",
});

export const approvalRateLimiter = createRateLimiter({
  name: "change-approval",
  windowMs: 5 * 60 * 1000,
  maxRequests: 40,
  keyGenerator: tenantUserKey,
  message: "Too many review actions submitted at once. Please slow down.",
});

export const apiReadRateLimiter = createRateLimiter({
  name: "api-read",
  windowMs: 60 * 1000,
  maxRequests: 180,
});
