import type { NextFunction, Request, Response } from "express";
import { getEnv } from "../config/env.js";
import { safeEqualStrings } from "../modules/auth/tokens.js";
import { AppError } from "./error-handler.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Protects cookie-authenticated state-changing requests against CSRF.
 * Requires `x-csrf-token` matching the server-side session token (constant-time)
 * and checks the `Origin` header against ALLOWED_ORIGINS when present.
 */
export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  if (!req.auth) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }

  const env = getEnv();
  const origin = req.header("origin");
  if (origin && !env.allowedOrigins.includes(origin)) {
    throw new AppError(403, "FORBIDDEN", "Cross-origin request blocked.");
  }

  const headerToken = req.header("x-csrf-token");
  if (!headerToken || !safeEqualStrings(headerToken, req.auth.csrfToken)) {
    throw new AppError(403, "FORBIDDEN", "Invalid or missing CSRF token.");
  }

  next();
}
