import type { OrganisationSettings, UserRole } from "@briefline/contracts";
import { getDatabasePool } from "../../infrastructure/database/pool.js";

export interface UserCredentialRow {
  id: string;
  organisation_id: string;
  email: string;
  display_name: string;
  password_hash: string;
  role: UserRole;
  org_name: string;
  org_slug: string;
  org_settings: OrganisationSettings | null;
}

export interface ActiveSessionRow {
  session_id: string;
  csrf_token: string;
  user_id: string;
  organisation_id: string;
  email: string;
  display_name: string;
  role: UserRole;
  org_name: string;
  org_slug: string;
  org_settings: OrganisationSettings | null;
}

export async function findUserByEmailForLogin(email: string): Promise<UserCredentialRow | null> {
  const result = await getDatabasePool().query<UserCredentialRow>(
    `SELECT
       u.id,
       u.organisation_id,
       u.email,
       u.display_name,
       u.password_hash,
       u.role,
       o.name AS org_name,
       o.slug AS org_slug,
       o.settings AS org_settings
     FROM users u
     INNER JOIN organisations o ON o.id = u.organisation_id
     WHERE u.email = $1
     LIMIT 1`,
    [email.toLowerCase()],
  );
  return result.rows[0] ?? null;
}

export async function createSessionRecord(params: {
  tokenHash: string;
  userId: string;
  organisationId: string;
  csrfToken: string;
  expiresAt: Date;
}): Promise<{ id: string }> {
  const result = await getDatabasePool().query<{ id: string }>(
    `INSERT INTO sessions (token_hash, user_id, organisation_id, csrf_token, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [params.tokenHash, params.userId, params.organisationId, params.csrfToken, params.expiresAt],
  );
  const row = result.rows[0];
  if (!row) {
    throw new Error("Failed to persist session record.");
  }
  return row;
}

export async function findActiveSessionByTokenHash(
  tokenHash: string,
): Promise<ActiveSessionRow | null> {
  const result = await getDatabasePool().query<ActiveSessionRow>(
    `SELECT
       s.id AS session_id,
       s.csrf_token,
       u.id AS user_id,
       u.organisation_id,
       u.email,
       u.display_name,
       u.role,
       o.name AS org_name,
       o.slug AS org_slug,
       o.settings AS org_settings
     FROM sessions s
     INNER JOIN users u
       ON u.id = s.user_id
      AND u.organisation_id = s.organisation_id
     INNER JOIN organisations o
       ON o.id = s.organisation_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
     LIMIT 1`,
    [tokenHash],
  );
  return result.rows[0] ?? null;
}

export async function revokeSessionById(
  organisationId: string,
  sessionId: string,
): Promise<void> {
  await getDatabasePool().query(
    `UPDATE sessions
     SET revoked_at = NOW()
     WHERE id = $1 AND organisation_id = $2 AND revoked_at IS NULL`,
    [sessionId, organisationId],
  );
}

export async function revokeSessionByTokenHash(tokenHash: string): Promise<void> {
  await getDatabasePool().query(
    `UPDATE sessions
     SET revoked_at = NOW()
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash],
  );
}
