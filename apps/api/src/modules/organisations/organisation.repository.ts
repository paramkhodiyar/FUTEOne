import type { OrganisationSettings, OrganisationSummary } from "@briefline/contracts";
import { getDatabasePool } from "../../infrastructure/database/pool.js";

interface OrganisationRow {
  id: string;
  name: string;
  slug: string;
  settings: OrganisationSettings | null;
}

function mapRow(row: OrganisationRow): OrganisationSummary {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    settings: row.settings ?? {},
  };
}

/**
 * Tenant-scoped organisation lookup.
 * Always constrains by the authenticated session's organisationId.
 */
export async function findOrganisationByTenant(
  authenticatedOrganisationId: string,
  targetOrganisationId: string = authenticatedOrganisationId,
): Promise<OrganisationSummary | null> {
  const result = await getDatabasePool().query<OrganisationRow>(
    `SELECT id, name, slug, settings
     FROM organisations
     WHERE id = $1 AND id = $2
     LIMIT 1`,
    [authenticatedOrganisationId, targetOrganisationId],
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}
