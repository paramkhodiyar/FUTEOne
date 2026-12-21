import { getPermissionsForRole, type AuthSessionInfo } from "@briefline/contracts";
import type { CookieOptions, Response } from "express";
import { getEnv } from "../../config/env.js";
import { AppError } from "../../middleware/error-handler.js";
import {
  createSessionRecord,
  findActiveSessionByTokenHash,
  findUserByEmailForLogin,
  revokeSessionById,
  revokeSessionByTokenHash,
} from "./auth.repository.js";
import { verifyDummyPassword, verifyPassword } from "./password.js";
import { generateOpaqueToken, hashSessionToken } from "./tokens.js";

const GENERIC_LOGIN_ERROR = "Invalid email or password.";

function getSessionCookieOptions(maxAgeMs: number): CookieOptions {
  const env = getEnv();
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeMs,
  };
}

function getCsrfCookieOptions(maxAgeMs: number): CookieOptions {
  const env = getEnv();
  return {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeMs,
  };
}

export function setAuthCookies(res: Response, rawSessionToken: string, csrfToken: string): void {
  const env = getEnv();
  const maxAgeMs = env.sessionTtlHours * 60 * 60 * 1000;
  res.cookie(env.sessionCookieName, rawSessionToken, getSessionCookieOptions(maxAgeMs));
  res.cookie(env.csrfCookieName, csrfToken, getCsrfCookieOptions(maxAgeMs));
}

export function clearAuthCookies(res: Response): void {
  const env = getEnv();
  res.clearCookie(env.sessionCookieName, getSessionCookieOptions(0));
  res.clearCookie(env.csrfCookieName, getCsrfCookieOptions(0));
}

export async function loginWithPassword(params: {
  email: string;
  password: string;
}): Promise<{
  sessionInfo: AuthSessionInfo;
  rawSessionToken: string;
  csrfToken: string;
}> {
  const user = await findUserByEmailForLogin(params.email);
  if (!user) {
    await verifyDummyPassword(params.password);
    throw new AppError(401, "UNAUTHORIZED", GENERIC_LOGIN_ERROR);
  }

  const passwordValid = await verifyPassword(user.password_hash, params.password);
  if (!passwordValid) {
    throw new AppError(401, "UNAUTHORIZED", GENERIC_LOGIN_ERROR);
  }

  const env = getEnv();
  const rawSessionToken = generateOpaqueToken(32);
  const csrfToken = generateOpaqueToken(32);
  const tokenHash = hashSessionToken(rawSessionToken);
  const expiresAt = new Date(Date.now() + env.sessionTtlHours * 60 * 60 * 1000);

  await createSessionRecord({
    tokenHash,
    userId: user.id,
    organisationId: user.organisation_id,
    csrfToken,
    expiresAt,
  });

  const sessionInfo: AuthSessionInfo = {
    user: {
      id: user.id,
      organisationId: user.organisation_id,
      email: user.email,
      displayName: user.display_name,
      role: user.role,
    },
    organisation: {
      id: user.organisation_id,
      name: user.org_name,
      slug: user.org_slug,
      settings: user.org_settings ?? {},
    },
    permissions: [...getPermissionsForRole(user.role)],
  };

  return { sessionInfo, rawSessionToken, csrfToken };
}

export async function getSessionInfoByToken(rawToken: string): Promise<AuthSessionInfo | null> {
  const row = await findActiveSessionByTokenHash(hashSessionToken(rawToken));
  if (!row) {
    return null;
  }

  return {
    user: {
      id: row.user_id,
      organisationId: row.organisation_id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
    },
    organisation: {
      id: row.organisation_id,
      name: row.org_name,
      slug: row.org_slug,
      settings: row.org_settings ?? {},
    },
    permissions: [...getPermissionsForRole(row.role)],
  };
}

export async function logoutSession(params: {
  organisationId?: string;
  sessionId?: string;
  rawToken?: string;
}): Promise<void> {
  if (params.organisationId && params.sessionId) {
    await revokeSessionById(params.organisationId, params.sessionId);
    return;
  }
  if (params.rawToken) {
    await revokeSessionByTokenHash(hashSessionToken(params.rawToken));
  }
}
