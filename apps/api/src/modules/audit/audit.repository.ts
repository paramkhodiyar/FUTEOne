import type { AuditLogRecord } from "@futeone/contracts";
import type pg from "pg";
import { getDatabasePool } from "../../infrastructure/database/pool.js";

type Queryable = Pick<pg.Pool, "query"> | Pick<pg.PoolClient, "query">;

interface AuditLogRow {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  event_type: string;
  target_type: string;
  target_reference: string;
  metadata: Record<string, unknown> | null;
  created_at: Date;
}

export async function recordAuditEvent(
  db: Queryable,
  params: {
    organisationId: string;
    actorId: string | null;
    eventType: string;
    targetType: string;
    targetReference: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await db.query(
    `INSERT INTO audit_logs (
       organisation_id,
       actor_id,
       event_type,
       target_type,
       target_reference,
       metadata
     )
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      params.organisationId,
      params.actorId,
      params.eventType,
      params.targetType,
      params.targetReference,
      JSON.stringify(params.metadata ?? {}),
    ],
  );
}

export async function listAuditLogsByTenant(
  organisationId: string,
  limit = 50,
): Promise<AuditLogRecord[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const result = await getDatabasePool().query<AuditLogRow>(
    `SELECT
       a.id,
       a.actor_id,
       u.display_name AS actor_name,
       a.event_type,
       a.target_type,
       a.target_reference,
       a.metadata,
       a.created_at
     FROM audit_logs a
     LEFT JOIN users u
       ON u.id = a.actor_id
      AND u.organisation_id = a.organisation_id
     WHERE a.organisation_id = $1
     ORDER BY a.created_at DESC
     LIMIT $2`,
    [organisationId, safeLimit],
  );

  return result.rows.map((row) => ({
    id: row.id,
    actorId: row.actor_id,
    actorName: row.actor_name,
    eventType: row.event_type,
    targetType: row.target_type,
    targetReference: row.target_reference,
    metadata: row.metadata ?? {},
    createdAt: row.created_at.toISOString(),
  }));
}
