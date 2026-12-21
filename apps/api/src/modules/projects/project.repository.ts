import type { ProjectSummary } from "@futeone/contracts";
import { getDatabasePool } from "../../infrastructure/database/pool.js";

interface ProjectRow {
  id: string;
  organisation_id: string;
  name: string;
  slug: string;
  description: string | null;
  latest_version_number: number;
  version_count: string;
  created_at: Date;
  updated_at: Date;
}

function mapProjectRow(row: ProjectRow): ProjectSummary {
  return {
    id: row.id,
    organisationId: row.organisation_id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    latestVersionNumber: Number(row.latest_version_number ?? 0),
    versionCount: Number(row.version_count ?? 0),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function listProjectsByTenant(
  organisationId: string,
  options?: { q?: string; limit?: number; offset?: number },
): Promise<ProjectSummary[]> {
  const search = options?.q?.trim() ? `%${options.q.trim()}%` : null;
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 100);
  const offset = Math.max(options?.offset ?? 0, 0);

  const result = await getDatabasePool().query<ProjectRow>(
    `SELECT
       p.id,
       p.organisation_id,
       p.name,
       p.slug,
       p.description,
       COALESCE(MAX(dv.version_number), 0)::int AS latest_version_number,
       COUNT(dv.id)::text AS version_count,
       p.created_at,
       p.updated_at
     FROM projects p
     LEFT JOIN document_versions dv
       ON dv.project_id = p.id
      AND dv.organisation_id = p.organisation_id
     WHERE p.organisation_id = $1
       AND ($2::text IS NULL OR p.name ILIKE $2 OR COALESCE(p.description, '') ILIKE $2)
     GROUP BY p.id
     ORDER BY p.updated_at DESC, p.name ASC
     LIMIT $3 OFFSET $4`,
    [organisationId, search, limit, offset],
  );
  return result.rows.map(mapProjectRow);
}

export async function countProjectsByTenant(organisationId: string, q?: string): Promise<number> {
  const search = q?.trim() ? `%${q.trim()}%` : null;
  const result = await getDatabasePool().query<{ total: string }>(
    `SELECT COUNT(*)::text AS total
     FROM projects p
     WHERE p.organisation_id = $1
       AND ($2::text IS NULL OR p.name ILIKE $2 OR COALESCE(p.description, '') ILIKE $2)`,
    [organisationId, search],
  );
  return Number(result.rows[0]?.total ?? 0);
}

export async function findProjectByTenant(
  organisationId: string,
  projectId: string,
): Promise<ProjectSummary | null> {
  const result = await getDatabasePool().query<ProjectRow>(
    `SELECT
       p.id,
       p.organisation_id,
       p.name,
       p.slug,
       p.description,
       COALESCE(MAX(dv.version_number), 0)::int AS latest_version_number,
       COUNT(dv.id)::text AS version_count,
       p.created_at,
       p.updated_at
     FROM projects p
     LEFT JOIN document_versions dv
       ON dv.project_id = p.id
      AND dv.organisation_id = p.organisation_id
     WHERE p.organisation_id = $1 AND p.id = $2
     GROUP BY p.id
     LIMIT 1`,
    [organisationId, projectId],
  );
  const row = result.rows[0];
  return row ? mapProjectRow(row) : null;
}
