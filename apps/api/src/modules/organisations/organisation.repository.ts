import type {
  OrganisationSettings,
  OrganisationSummary,
  UpdateOrganisationSettingsInput,
} from "@futeone/contracts";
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

export async function updateOrganisationSettings(
  organisationId: string,
  input: UpdateOrganisationSettingsInput,
): Promise<OrganisationSummary | null> {
  const settingsPatch: Record<string, unknown> = {};
  if (input.tagline !== undefined) {
    settingsPatch.tagline = input.tagline;
  }
  if (input.requireDecisionComment !== undefined) {
    settingsPatch.requireDecisionComment = input.requireDecisionComment;
  }

  const result = await getDatabasePool().query<OrganisationRow>(
    `UPDATE organisations
     SET name = COALESCE($2, name),
         settings = COALESCE(settings, '{}'::jsonb) || $3::jsonb,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, name, slug, settings`,
    [organisationId, input.name ?? null, JSON.stringify(settingsPatch)],
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}
