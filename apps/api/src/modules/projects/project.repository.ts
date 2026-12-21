import type { ProjectSummary } from "@briefline/contracts";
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

export async function listProjectsByTenant(organisationId: string): Promise<ProjectSummary[]> {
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
     GROUP BY p.id
     ORDER BY p.updated_at DESC, p.name ASC`,
    [organisationId],
  );
  return result.rows.map(mapProjectRow);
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
