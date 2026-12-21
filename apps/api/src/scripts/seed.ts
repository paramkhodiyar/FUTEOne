import type { Department } from "@futeone/contracts";
import type pg from "pg";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getEnv } from "../config/env.js";
import { closeDatabasePool, getDatabasePool } from "../infrastructure/database/pool.js";
import { privateStorage } from "../infrastructure/storage/local-storage.js";
import { DEMO_ACCOUNTS } from "../modules/auth/demo-accounts.js";
import { hashPassword } from "../modules/auth/password.js";
import { computeDeterministicDiff } from "../modules/comparisons/diff.js";
import { recordAuditEvent } from "../modules/audit/audit.repository.js";
import { createApprovalNotifications } from "../modules/notifications/notification.repository.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_DIR = path.resolve(__dirname, "../../sample-briefs");

interface SeedOrg {
  name: string;
  slug: string;
  settings: Record<string, unknown>;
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
      requireDecisionComment: false,
    },
  },
  {
    name: "Beta Properties",
    slug: "beta",
    settings: {
      brandColor: "#87553A",
      tagline: "Maple Court portfolio",
      requireDecisionComment: false,
    },
  },
];

const SEED_PROJECTS: readonly SeedProject[] = [
  {
    orgSlug: "alpha",
    name: "Cedar Heights",
    slug: "cedar-heights",
    description: "Residential development brief revision tracking.",
  },
  {
    orgSlug: "beta",
    name: "Maple Court",
    slug: "maple-court",
    description: "Residential development brief owned by Beta Properties.",
  },
];

function getRequiredSeedPassword(envKey: string): string {
  const value = process.env[envKey];
  if (!value || value.length < 8) {
    throw new Error(
      `Missing or weak ${envKey}. Provide a password of at least 8 characters in your local .env before running db:seed.`,
    );
  }
  return value;
}

async function ensureSeedVersion(
  client: pg.PoolClient,
  params: {
    organisationId: string;
    projectId: string;
    versionNumber: number;
    fileName: string;
    storageKey: string;
    uploadedById: string;
  },
): Promise<{ id: string; text: string }> {
  const fileBuffer = await fs.readFile(path.join(SAMPLE_DIR, params.fileName));
  const text = fileBuffer.toString("utf8").replace(/\r\n/g, "\n").trim();
  const sha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");

  await privateStorage.save(params.storageKey, fileBuffer);

  const existing = await client.query<{ id: string }>(
    `SELECT id FROM document_versions
     WHERE organisation_id = $1 AND project_id = $2 AND version_number = $3
     LIMIT 1`,
    [params.organisationId, params.projectId, params.versionNumber],
  );
  if (existing.rows[0]) {
    return { id: existing.rows[0].id, text };
  }

  const inserted = await client.query<{ id: string }>(
    `INSERT INTO document_versions (
       organisation_id, project_id, version_number, file_name,
       mime_type, size_bytes, sha256, storage_key, extracted_text, uploaded_by_id
     )
     VALUES ($1, $2, $3, $4, 'text/plain', $5, $6, $7, $8, $9)
     RETURNING id`,
    [
      params.organisationId,
      params.projectId,
      params.versionNumber,
      params.fileName,
      fileBuffer.length,
      sha256,
      params.storageKey,
      text,
      params.uploadedById,
    ],
  );
  return { id: inserted.rows[0]!.id, text };
}

async function seed(): Promise<void> {
  const env = getEnv();
  if (env.isProduction) {
    throw new Error("Refusing to run demo seed script when NODE_ENV=production.");
  }

  const preparedPasswords = new Map<string, string>();
  for (const user of DEMO_ACCOUNTS) {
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
      orgIdBySlug.set(org.slug, result.rows[0]!.id);
    }

    const userIdByEmail = new Map<string, string>();
    for (const user of DEMO_ACCOUNTS) {
      const organisationId = orgIdBySlug.get(user.orgSlug)!;
      const passwordHash = await hashPassword(preparedPasswords.get(user.email)!);
      const result = await client.query<{ id: string }>(
        `INSERT INTO users (organisation_id, email, display_name, password_hash, role)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email) DO UPDATE
           SET organisation_id = EXCLUDED.organisation_id,
               display_name = EXCLUDED.display_name,
               password_hash = EXCLUDED.password_hash,
               role = EXCLUDED.role,
               updated_at = NOW()
         RETURNING id`,
        [organisationId, user.email.toLowerCase(), user.displayName, passwordHash, user.role],
      );
      userIdByEmail.set(user.email, result.rows[0]!.id);
    }

    const projectIdByKey = new Map<string, string>();
    for (const project of SEED_PROJECTS) {
      const organisationId = orgIdBySlug.get(project.orgSlug)!;
      const result = await client.query<{ id: string }>(
        `INSERT INTO projects (organisation_id, name, slug, description)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (organisation_id, slug) DO UPDATE
           SET name = EXCLUDED.name,
               description = EXCLUDED.description,
               updated_at = NOW()
         RETURNING id`,
        [organisationId, project.name, project.slug, project.description],
      );
      projectIdByKey.set(`${project.orgSlug}:${project.slug}`, result.rows[0]!.id);
    }

    const alphaOrgId = orgIdBySlug.get("alpha")!;
    const betaOrgId = orgIdBySlug.get("beta")!;
    const alphaProjectId = projectIdByKey.get("alpha:cedar-heights")!;
    const betaProjectId = projectIdByKey.get("beta:maple-court")!;
    const alphaDesignerId = userIdByEmail.get("alpha-designer@alpha.example")!;
    const alphaReviewerId = userIdByEmail.get("alpha-reviewer@alpha.example")!;
    const betaReviewerId = userIdByEmail.get("beta-reviewer@beta.example")!;

    const alphaV1 = await ensureSeedVersion(client, {
      organisationId: alphaOrgId,
      projectId: alphaProjectId,
      versionNumber: 1,
      fileName: "alpha-cedar-heights-v1.txt",
      storageKey: `seed/alpha/cedar-heights-v1.txt`,
      uploadedById: alphaDesignerId,
    });
    const alphaV2 = await ensureSeedVersion(client, {
      organisationId: alphaOrgId,
      projectId: alphaProjectId,
      versionNumber: 2,
      fileName: "alpha-cedar-heights-v2.txt",
      storageKey: `seed/alpha/cedar-heights-v2.txt`,
      uploadedById: alphaDesignerId,
    });
    await ensureSeedVersion(client, {
      organisationId: betaOrgId,
      projectId: betaProjectId,
      versionNumber: 1,
      fileName: "beta-maple-court-v1.txt",
      storageKey: `seed/beta/maple-court-v1.txt`,
      uploadedById: betaReviewerId,
    });

    const existingComparison = await client.query<{ id: string }>(
      `SELECT id FROM comparisons
       WHERE project_id = $1 AND old_version_id = $2 AND new_version_id = $3
       LIMIT 1`,
      [alphaProjectId, alphaV1.id, alphaV2.id],
    );

    if (!existingComparison.rows[0]) {
      const diffLines = computeDeterministicDiff(alphaV1.text, alphaV2.text);
      const comparisonId = (
        await client.query<{ id: string }>(
          `INSERT INTO comparisons (
             organisation_id, project_id, old_version_id, new_version_id,
             status, summary, diff_lines, ai_model, attempt_count, created_by_id, completed_at
           )
           VALUES ($1, $2, $3, $4, 'COMPLETED', $5, $6::jsonb, 'manual-verification', 1, $7, NOW())
           RETURNING id`,
          [
            alphaOrgId,
            alphaProjectId,
            alphaV1.id,
            alphaV2.id,
            "Three updates traced between Cedar Heights v1 and v2. Apartment mix is unchanged.",
            JSON.stringify(diffLines),
            alphaDesignerId,
          ],
        )
      ).rows[0]!.id;

      const seedChanges: Array<{
        field: string;
        oldValue: string;
        newValue: string;
        evidenceOld: string;
        evidenceNew: string;
        departments: Department[];
        suggestedAction: string;
        impactType: "EXPLICIT" | "INFERRED";
        reviewStatus: "APPROVED" | "PENDING";
        decisionComment?: string;
      }> = [
        {
          field: "Entrance facade",
          oldValue: "limestone",
          newValue: "terracotta",
          evidenceOld: "Entrance facade: limestone.",
          evidenceNew: "Entrance facade: terracotta.",
          departments: ["DESIGN", "MARKETING"],
          suggestedAction:
            "Update brochure exterior visuals and entrance material callouts before print.",
          impactType: "EXPLICIT",
          reviewStatus: "APPROVED",
          decisionComment: "Approved — matches the revised architectural finish schedule.",
        },
        {
          field: "Clubhouse area",
          oldValue: "1,200 sqm",
          newValue: "1,350 sqm",
          evidenceOld: "Clubhouse area: 1,200 sqm.",
          evidenceNew: "Clubhouse area: 1,350 sqm.",
          departments: ["MARKETING", "SALES"],
          suggestedAction:
            "Refresh amenity specification sheets, floor area tables, and buyer pitch decks.",
          impactType: "EXPLICIT",
          reviewStatus: "PENDING",
        },
        {
          field: "Sales gallery opening",
          oldValue: "15 March 2027",
          newValue: "22 March 2027",
          evidenceOld: "Sales gallery opening: 15 March 2027.",
          evidenceNew: "Sales gallery opening: 22 March 2027.",
          departments: ["MARKETING", "SALES"],
          suggestedAction:
            "Likely shifts launch campaign timing and VIP invite schedule by one week.",
          impactType: "INFERRED",
          reviewStatus: "PENDING",
        },
      ];

      for (const change of seedChanges) {
        const changeId = (
          await client.query<{ id: string }>(
            `INSERT INTO detected_changes (
               organisation_id, project_id, comparison_id, field, change_kind,
               old_value, new_value, evidence_old, evidence_new, evidence_verified,
               affected_departments, suggested_action, impact_type, review_status
             )
             VALUES ($1, $2, $3, $4, 'MODIFIED', $5, $6, $7, $8, TRUE, $9::text[], $10, $11, $12)
             RETURNING id`,
            [
              alphaOrgId,
              alphaProjectId,
              comparisonId,
              change.field,
              change.oldValue,
              change.newValue,
              change.evidenceOld,
              change.evidenceNew,
              change.departments,
              change.suggestedAction,
              change.impactType,
              change.reviewStatus,
            ],
          )
        ).rows[0]!.id;

        if (change.reviewStatus === "APPROVED") {
          const decisionId = (
            await client.query<{ id: string }>(
              `INSERT INTO review_decisions (organisation_id, change_id, reviewer_id, decision, comment)
               VALUES ($1, $2, $3, 'APPROVED', $4)
               RETURNING id`,
              [alphaOrgId, changeId, alphaReviewerId, change.decisionComment ?? "Approved."],
            )
          ).rows[0]!.id;

          const notificationsCreated = await createApprovalNotifications(client, {
            organisationId: alphaOrgId,
            changeId,
            projectName: "Cedar Heights",
            field: change.field,
            oldValue: change.oldValue,
            newValue: change.newValue,
            affectedDepartments: change.departments,
          });

          await recordAuditEvent(client, {
            organisationId: alphaOrgId,
            actorId: alphaReviewerId,
            eventType: "CHANGE_APPROVED",
            targetType: "detected_change",
            targetReference: changeId,
            metadata: {
              decisionId,
              projectId: alphaProjectId,
              field: change.field,
              decision: "APPROVED",
              affectedDepartments: change.departments,
              notificationsCreated,
              seeded: true,
            },
          });
        }
      }
    }

    await client.query("COMMIT");
    console.warn(
      `Seed complete: ${SEED_ORGANISATIONS.length} organisations, ${SEED_PROJECTS.length} projects, ${DEMO_ACCOUNTS.length} accounts, sample briefs, comparison, changes, and approval alerts.`,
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
