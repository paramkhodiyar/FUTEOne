import type { NextFunction, Request, Response } from "express";
import { getEnv } from "../config/env.js";
import { findActiveSessionByTokenHash } from "../modules/auth/auth.repository.js";
import { hashSessionToken } from "../modules/auth/tokens.js";
import { AppError } from "./error-handler.js";

/**
 * Authenticates requests from the HttpOnly session cookie stored hashed in PostgreSQL.
 * Derives both `req.auth` and `req.tenant` strictly from server-side state —
 * never trusts client-supplied organisation IDs or role headers.
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const env = getEnv();
  const rawToken = req.cookies?.[env.sessionCookieName] as string | undefined;

  if (!rawToken || typeof rawToken !== "string" || rawToken.length < 16) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }

  const session = await findActiveSessionByTokenHash(hashSessionToken(rawToken));
  if (!session) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }

  req.auth = Object.freeze({
    sessionId: session.session_id,
    userId: session.user_id,
    organisationId: session.organisation_id,
    email: session.email,
    displayName: session.display_name,
    role: session.role,
    csrfToken: session.csrf_token,
  });

  req.tenant = Object.freeze({
    organisationId: session.organisation_id,
  });

  next();
}
