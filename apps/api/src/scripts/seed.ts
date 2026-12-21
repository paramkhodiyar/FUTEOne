import type { UserRole } from "@briefline/contracts";
import { getEnv } from "../config/env.js";
import { closeDatabasePool, getDatabasePool } from "../infrastructure/database/pool.js";
import { hashPassword } from "../modules/auth/password.js";

interface SeedOrg {
  name: string;
  slug: string;
  settings: Record<string, unknown>;
}

interface SeedUser {
  orgSlug: string;
  email: string;
  displayName: string;
  role: UserRole;
  passwordEnvKey: string;
}

interface SeedProject {
  orgSlug: string;
  name: string;
  slug: string;
  description: string;
}

const SEED_ORGANISATIONS: readonly SeedOrg[] = [
  {
    name: "Alpha Developments",
    slug: "alpha",
    settings: {
      brandColor: "#53604A",
      tagline: "Cedar Heights portfolio",
      requireDecisionComment: true,
    },
  },
  {
    name: "Beta Properties",
    slug: "beta",
    settings: {
      brandColor: "#87553A",
      tagline: "Maple Court portfolio",
      requireDecisionComment: true,
    },
  },
];

const SEED_PROJECTS: readonly SeedProject[] = [
  {
    orgSlug: "alpha",
    name: "Cedar Heights",
    slug: "cedar-heights",
    description: "Fictional residential brief used for Alpha revision tracking.",
  },
  {
    orgSlug: "beta",
    name: "Maple Court",
    slug: "maple-court",
    description: "Fictional residential brief owned by Beta Properties.",
  },
];

// Synthetic assessment demo accounts required by fute-assignment-brief.md.
const SEED_USERS: readonly SeedUser[] = [
  {
    orgSlug: "alpha",
    email: "alpha-designer@alpha.example",
    displayName: "Alpha Designer",
    role: "DESIGNER",
    passwordEnvKey: "SEED_ALPHA_DESIGNER_PASSWORD",
  },
  {
    orgSlug: "alpha",
    email: "alpha-reviewer@alpha.example",
    displayName: "Alpha Reviewer",
    role: "REVIEWER",
    passwordEnvKey: "SEED_ALPHA_REVIEWER_PASSWORD",
  },
  {
    orgSlug: "alpha",
    email: "alpha-marketing@alpha.example",
    displayName: "Alpha Marketing",
    role: "MARKETING",
    passwordEnvKey: "SEED_ALPHA_MARKETING_PASSWORD",
  },
  {
    orgSlug: "beta",
    email: "beta-reviewer@beta.example",
    displayName: "Beta Reviewer",
    role: "REVIEWER",
    passwordEnvKey: "SEED_BETA_REVIEWER_PASSWORD",
  },
];

function getRequiredSeedPassword(envKey: string): string {
  const value = process.env[envKey];
  if (!value || value.length < 10) {
    throw new Error(
      `Missing or weak ${envKey}. Provide a password of at least 10 characters in your local .env before running db:seed.`,
    );
  }
  return value;
}

async function seed(): Promise<void> {
  const env = getEnv();
  if (env.isProduction) {
    throw new Error("Refusing to run demo seed script when NODE_ENV=production.");
  }

  // Validate all password env vars before writing anything to Postgres.
  const preparedPasswords = new Map<string, string>();
  for (const user of SEED_USERS) {
    preparedPasswords.set(user.email, getRequiredSeedPassword(user.passwordEnvKey));
  }

  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");

    const orgIdBySlug = new Map<string, string>();
    for (const org of SEED_ORGANISATIONS) {
      const result = await client.query<{ id: string }>(
        `INSERT INTO organisations (name, slug, settings)
         VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (slug) DO UPDATE
           SET name = EXCLUDED.name,
               settings = EXCLUDED.settings,
               updated_at = NOW()
         RETURNING id`,
        [org.name, org.slug, JSON.stringify(org.settings)],
      );
      const row = result.rows[0];
      if (!row) {
        throw new Error(`Failed to upsert organisation ${org.slug}`);
      }
      orgIdBySlug.set(org.slug, row.id);
    }

    for (const user of SEED_USERS) {
      const organisationId = orgIdBySlug.get(user.orgSlug);
      if (!organisationId) {
        throw new Error(`Organisation slug not found: ${user.orgSlug}`);
      }
      const passwordHash = await hashPassword(preparedPasswords.get(user.email)!);
      await client.query(
        `INSERT INTO users (organisation_id, email, display_name, password_hash, role)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email) DO UPDATE
           SET organisation_id = EXCLUDED.organisation_id,
               display_name = EXCLUDED.display_name,
               password_hash = EXCLUDED.password_hash,
               role = EXCLUDED.role,
               updated_at = NOW()`,
        [organisationId, user.email.toLowerCase(), user.displayName, passwordHash, user.role],
      );
    }

    for (const project of SEED_PROJECTS) {
      const organisationId = orgIdBySlug.get(project.orgSlug);
      if (!organisationId) {
        throw new Error(`Organisation slug not found: ${project.orgSlug}`);
      }
      await client.query(
        `INSERT INTO projects (organisation_id, name, slug, description)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (organisation_id, slug) DO UPDATE
           SET name = EXCLUDED.name,
               description = EXCLUDED.description,
               updated_at = NOW()`,
        [organisationId, project.name, project.slug, project.description],
      );
    }

    await client.query("COMMIT");
    console.warn(
      `Seed complete: ${SEED_ORGANISATIONS.length} organisations, ${SEED_PROJECTS.length} projects, ${SEED_USERS.length} demo accounts.`,
    );
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await closeDatabasePool();
  }
}

seed().catch((err) => {
  console.error(err instanceof Error ? err.message : "Seed failed");
  process.exit(1);
});
