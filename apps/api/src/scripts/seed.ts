import type { Department } from "@futeone/contracts";
import type pg from "pg";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getEnv } from "../config/env.js";
import { closeDatabasePool, getDatabasePool } from "../infrastructure/database/pool.js";
import { privateStorage } from "../infrastructure/storage/local-storage.js";
import { recordAuditEvent } from "../modules/audit/audit.repository.js";
import { DEMO_ACCOUNTS } from "../modules/auth/demo-accounts.js";
import { hashPassword } from "../modules/auth/password.js";
import { computeDeterministicDiff } from "../modules/comparisons/diff.js";
import {
  createApprovalNotifications,
  createPendingReviewNotifications,
  createRejectionNotifications,
} from "../modules/notifications/notification.repository.js";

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

interface SeedChangeSpec {
  field: string;
  oldValue: string;
  newValue: string;
  evidenceOld: string;
  evidenceNew: string;
  departments: Department[];
  suggestedAction: string;
  impactType: "EXPLICIT" | "INFERRED";
  reviewStatus: "APPROVED" | "REJECTED" | "PENDING";
  decisionComment?: string;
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
    orgSlug: "alpha",
    name: "Harbor Pavilion",
    slug: "harbor-pavilion",
    description: "Waterfront mixed-use brief (fictional demo dataset).",
  },
  {
    orgSlug: "alpha",
    name: "Orchard Terrace",
    slug: "orchard-terrace",
    description: "Mid-rise courtyard community with full multi-section brief (fictional).",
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

async function ensureSeedComparison(
  client: pg.PoolClient,
  params: {
    organisationId: string;
    projectId: string;
    projectName: string;
    oldVersion: { id: string; text: string };
    newVersion: { id: string; text: string };
    summary: string;
    designerId: string;
    reviewerId: string;
    changes: SeedChangeSpec[];
  },
): Promise<void> {
  const existing = await client.query<{ id: string }>(
    `SELECT id FROM comparisons
     WHERE project_id = $1 AND old_version_id = $2 AND new_version_id = $3
     LIMIT 1`,
    [params.projectId, params.oldVersion.id, params.newVersion.id],
  );
  if (existing.rows[0]) {
    return;
  }

  const diffLines = computeDeterministicDiff(params.oldVersion.text, params.newVersion.text);
  const comparisonId = (
    await client.query<{ id: string }>(
      `INSERT INTO comparisons (
         organisation_id, project_id, old_version_id, new_version_id,
         status, summary, diff_lines, ai_model, attempt_count, created_by_id, completed_at
       )
       VALUES ($1, $2, $3, $4, 'COMPLETED', $5, $6::jsonb, 'manual-verification', 1, $7, NOW())
       RETURNING id`,
      [
        params.organisationId,
        params.projectId,
        params.oldVersion.id,
        params.newVersion.id,
        params.summary,
        JSON.stringify(diffLines),
        params.designerId,
      ],
    )
  ).rows[0]!.id;

  for (const change of params.changes) {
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
          params.organisationId,
          params.projectId,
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

    if (change.reviewStatus === "APPROVED" || change.reviewStatus === "REJECTED") {
      const comment = change.decisionComment ?? null;
      const decisionId = (
        await client.query<{ id: string }>(
          `INSERT INTO review_decisions (organisation_id, change_id, reviewer_id, decision, comment)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [params.organisationId, changeId, params.reviewerId, change.reviewStatus, comment],
        )
      ).rows[0]!.id;

      let notificationsCreated = 0;
      if (change.reviewStatus === "APPROVED") {
        notificationsCreated = await createApprovalNotifications(client, {
          organisationId: params.organisationId,
          changeId,
          projectName: params.projectName,
          field: change.field,
          oldValue: change.oldValue,
          newValue: change.newValue,
          affectedDepartments: change.departments,
          comment,
        });
      } else if (comment) {
        notificationsCreated = await createRejectionNotifications(client, {
          organisationId: params.organisationId,
          changeId,
          projectName: params.projectName,
          field: change.field,
          comment,
        });
      }

      await recordAuditEvent(client, {
        organisationId: params.organisationId,
        actorId: params.reviewerId,
        eventType: change.reviewStatus === "APPROVED" ? "CHANGE_APPROVED" : "CHANGE_REJECTED",
        targetType: "detected_change",
        targetReference: changeId,
        metadata: {
          decisionId,
          projectId: params.projectId,
          field: change.field,
          decision: change.reviewStatus,
          affectedDepartments: change.departments,
          notificationsCreated,
          seeded: true,
        },
      });
    } else if (change.reviewStatus === "PENDING") {
      await createPendingReviewNotifications(client, {
        organisationId: params.organisationId,
        projectName: params.projectName,
        changes: [
          {
            id: changeId,
            field: change.field,
            oldValue: change.oldValue,
            newValue: change.newValue,
          },
        ],
      });
    }
  }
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
    const cedarId = projectIdByKey.get("alpha:cedar-heights")!;
    const harborId = projectIdByKey.get("alpha:harbor-pavilion")!;
    const orchardId = projectIdByKey.get("alpha:orchard-terrace")!;
    const mapleId = projectIdByKey.get("beta:maple-court")!;
    const alphaDesignerId = userIdByEmail.get("alpha-designer@alpha.example")!;
    const alphaReviewerId = userIdByEmail.get("alpha-reviewer@alpha.example")!;
    const betaReviewerId = userIdByEmail.get("beta-reviewer@beta.example")!;

    const cedarV1 = await ensureSeedVersion(client, {
      organisationId: alphaOrgId,
      projectId: cedarId,
      versionNumber: 1,
      fileName: "alpha-cedar-heights-v1.txt",
      storageKey: "seed/alpha/cedar-heights-v1.txt",
      uploadedById: alphaDesignerId,
    });
    const cedarV2 = await ensureSeedVersion(client, {
      organisationId: alphaOrgId,
      projectId: cedarId,
      versionNumber: 2,
      fileName: "alpha-cedar-heights-v2.txt",
      storageKey: "seed/alpha/cedar-heights-v2.txt",
      uploadedById: alphaDesignerId,
    });
    const harborV1 = await ensureSeedVersion(client, {
      organisationId: alphaOrgId,
      projectId: harborId,
      versionNumber: 1,
      fileName: "alpha-harbor-pavilion-v1.txt",
      storageKey: "seed/alpha/harbor-pavilion-v1.txt",
      uploadedById: alphaDesignerId,
    });
    const harborV2 = await ensureSeedVersion(client, {
      organisationId: alphaOrgId,
      projectId: harborId,
      versionNumber: 2,
      fileName: "alpha-harbor-pavilion-v2.txt",
      storageKey: "seed/alpha/harbor-pavilion-v2.txt",
      uploadedById: alphaDesignerId,
    });
    const harborV3 = await ensureSeedVersion(client, {
      organisationId: alphaOrgId,
      projectId: harborId,
      versionNumber: 3,
      fileName: "alpha-harbor-pavilion-v3.txt",
      storageKey: "seed/alpha/harbor-pavilion-v3.txt",
      uploadedById: alphaDesignerId,
    });
    const orchardV1 = await ensureSeedVersion(client, {
      organisationId: alphaOrgId,
      projectId: orchardId,
      versionNumber: 1,
      fileName: "alpha-orchard-terrace-v1.txt",
      storageKey: "seed/alpha/orchard-terrace-v1.txt",
      uploadedById: alphaDesignerId,
    });
    const orchardV2 = await ensureSeedVersion(client, {
      organisationId: alphaOrgId,
      projectId: orchardId,
      versionNumber: 2,
      fileName: "alpha-orchard-terrace-v2.txt",
      storageKey: "seed/alpha/orchard-terrace-v2.txt",
      uploadedById: alphaDesignerId,
    });
    await ensureSeedVersion(client, {
      organisationId: betaOrgId,
      projectId: mapleId,
      versionNumber: 1,
      fileName: "beta-maple-court-v1.txt",
      storageKey: "seed/beta/maple-court-v1.txt",
      uploadedById: betaReviewerId,
    });

    await ensureSeedComparison(client, {
      organisationId: alphaOrgId,
      projectId: cedarId,
      projectName: "Cedar Heights",
      oldVersion: cedarV1,
      newVersion: cedarV2,
      summary: "Three updates traced between Cedar Heights v1 and v2. Apartment mix is unchanged.",
      designerId: alphaDesignerId,
      reviewerId: alphaReviewerId,
      changes: [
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
      ],
    });

    await ensureSeedComparison(client, {
      organisationId: alphaOrgId,
      projectId: harborId,
      projectName: "Harbor Pavilion",
      oldVersion: harborV1,
      newVersion: harborV2,
      summary:
        "Three updates traced between Harbor Pavilion v1 and v2. Landscape theme is unchanged.",
      designerId: alphaDesignerId,
      reviewerId: alphaReviewerId,
      changes: [
        {
          field: "Lobby glazing",
          oldValue: "clear low-iron glass",
          newValue: "bronze tinted glass",
          evidenceOld: "Lobby glazing: clear low-iron glass.",
          evidenceNew: "Lobby glazing: bronze tinted glass.",
          departments: ["DESIGN", "MARKETING"],
          suggestedAction: "Update interior lobby renders and lighting notes for brochures.",
          impactType: "EXPLICIT",
          reviewStatus: "APPROVED",
          decisionComment: "Matches the solar-control facade specification.",
        },
        {
          field: "Rooftop lounge hours",
          oldValue: "8 AM to 10 PM",
          newValue: "7 AM to 11 PM",
          evidenceOld: "Rooftop lounge hours: 8 AM to 10 PM.",
          evidenceNew: "Rooftop lounge hours: 7 AM to 11 PM.",
          departments: ["MARKETING", "SALES"],
          suggestedAction: "Hold FAQ updates until municipal noise permit clears.",
          impactType: "INFERRED",
          reviewStatus: "REJECTED",
          decisionComment:
            "Municipal permit caps evening hours at 10 PM — revert this in v3 before republishing.",
        },
        {
          field: "Visitor parking bays",
          oldValue: "24 spaces",
          newValue: "32 spaces",
          evidenceOld: "Visitor parking bays: 24 spaces.",
          evidenceNew: "Visitor parking bays: 32 spaces.",
          departments: ["SALES"],
          suggestedAction: "Update buyer parking sheet and site arrival map.",
          impactType: "EXPLICIT",
          reviewStatus: "PENDING",
        },
      ],
    });

    await ensureSeedComparison(client, {
      organisationId: alphaOrgId,
      projectId: harborId,
      projectName: "Harbor Pavilion",
      oldVersion: harborV2,
      newVersion: harborV3,
      summary:
        "Expanded Harbor Pavilion v3 brief confirms permit-compliant lounge hours and adds arrival canopy and EV charging details.",
      designerId: alphaDesignerId,
      reviewerId: alphaReviewerId,
      changes: [
        {
          field: "Drop-off canopy",
          oldValue: "",
          newValue: "cantilevered anodized aluminum with recessed warm LED strips",
          evidenceOld: "",
          evidenceNew:
            "Drop-off canopy: cantilevered anodized aluminum with recessed warm LED strips.",
          departments: ["DESIGN", "MARKETING"],
          suggestedAction: "Incorporate new canopy finish into dusk exterior renders.",
          impactType: "EXPLICIT",
          reviewStatus: "PENDING",
        },
        {
          field: "EV charging bays",
          oldValue: "",
          newValue: "28 dual-port chargers across levels B1 and B2",
          evidenceOld: "",
          evidenceNew: "EV charging bays: 28 dual-port chargers across levels B1 and B2.",
          departments: ["MARKETING", "SALES"],
          suggestedAction: "Highlight EV readiness in buyer brochure sustainability callouts.",
          impactType: "EXPLICIT",
          reviewStatus: "PENDING",
        },
      ],
    });

    await ensureSeedComparison(client, {
      organisationId: alphaOrgId,
      projectId: orchardId,
      projectName: "Orchard Terrace",
      oldVersion: orchardV1,
      newVersion: orchardV2,
      summary:
        "Seven revisions detected across facade, co-working, courtyard landscape, parking, solar, retail hours, and possession target.",
      designerId: alphaDesignerId,
      reviewerId: alphaReviewerId,
      changes: [
        {
          field: "Exterior cladding",
          oldValue: "textured pale sandstone with dark bronze window mullions",
          newValue: "fluted architectural terracotta with matte charcoal window mullions",
          evidenceOld:
            "Exterior cladding: textured pale sandstone with dark bronze window mullions.",
          evidenceNew:
            "Exterior cladding: fluted architectural terracotta with matte charcoal window mullions.",
          departments: ["DESIGN", "MARKETING"],
          suggestedAction:
            "Regenerate hero elevation renders and update material board swatches before print freeze.",
          impactType: "EXPLICIT",
          reviewStatus: "PENDING",
        },
        {
          field: "Co-working lounge area",
          oldValue: "260 sqm with 28 hot desks and 3 phone booths",
          newValue: "340 sqm with 38 hot desks and 4 acoustic phone booths",
          evidenceOld: "Co-working lounge area: 260 sqm with 28 hot desks and 3 phone booths.",
          evidenceNew:
            "Co-working lounge area: 340 sqm with 38 hot desks and 4 acoustic phone booths.",
          departments: ["MARKETING", "SALES"],
          suggestedAction: "Update remote-work amenity highlight card and sales deck counts.",
          impactType: "EXPLICIT",
          reviewStatus: "PENDING",
        },
        {
          field: "Basement parking ratio",
          oldValue: "1.25 bays per apartment",
          newValue: "1.50 bays per apartment",
          evidenceOld: "Basement parking ratio: 1.25 bays per apartment.",
          evidenceNew: "Basement parking ratio: 1.50 bays per apartment.",
          departments: ["SALES"],
          suggestedAction: "Refresh pricing FAQ and buyer allocation matrix.",
          impactType: "EXPLICIT",
          reviewStatus: "PENDING",
        },
        {
          field: "Solar rooftop capacity",
          oldValue: "90 kW grid-tied array powering common lighting",
          newValue: "135 kW grid-tied array with battery backup for lifts",
          evidenceOld: "Solar rooftop capacity: 90 kW grid-tied array powering common lighting.",
          evidenceNew:
            "Solar rooftop capacity: 135 kW grid-tied array with battery backup for lifts.",
          departments: ["MARKETING", "SALES"],
          suggestedAction:
            "Add lift backup note to sustainability summary and buyer talking points.",
          impactType: "INFERRED",
          reviewStatus: "PENDING",
        },
        {
          field: "Possession target",
          oldValue: "Q2 2029",
          newValue: "Q3 2029",
          evidenceOld: "Possession target: Q2 2029.",
          evidenceNew: "Possession target: Q3 2029.",
          departments: ["MARKETING", "SALES"],
          suggestedAction:
            "Likely shifts payment milestone schedule and buyer handover notices by one quarter.",
          impactType: "INFERRED",
          reviewStatus: "PENDING",
        },
        {
          field: "Central courtyard water feature",
          oldValue: "stepped granite reflecting basin",
          newValue: "shallow terraced bio-pond with native lilies",
          evidenceOld: "Central courtyard water feature: stepped granite reflecting basin.",
          evidenceNew:
            "Central courtyard water feature: shallow terraced bio-pond with native lilies.",
          departments: ["DESIGN", "MARKETING"],
          suggestedAction: "Replace courtyard aerial visual in launch brochure.",
          impactType: "EXPLICIT",
          reviewStatus: "APPROVED",
          decisionComment: "Approved — aligns with updated landscape drainage strategy.",
        },
        {
          field: "Ground-floor retail hours",
          oldValue: "8 AM to 9 PM daily",
          newValue: "7 AM to 11 PM daily",
          evidenceOld: "Ground-floor retail hours: 8 AM to 9 PM daily.",
          evidenceNew: "Ground-floor retail hours: 7 AM to 11 PM daily.",
          departments: ["MARKETING", "SALES"],
          suggestedAction: "Do not advertise extended hours until residential noise study closes.",
          impactType: "INFERRED",
          reviewStatus: "REJECTED",
          decisionComment:
            "Conflicts with quiet-hours covenant for ground-floor duplexes — keep 9 PM close.",
        },
      ],
    });

    await client.query("COMMIT");
    console.warn(
      `Seed complete: ${SEED_ORGANISATIONS.length} organisations, ${SEED_PROJECTS.length} projects, ${DEMO_ACCOUNTS.length} accounts, sample briefs, comparisons, changes, and alerts.`,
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
