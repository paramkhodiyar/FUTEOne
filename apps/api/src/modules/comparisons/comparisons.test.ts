import type { UserRole } from "@futeone/contracts";
import dotenv from "dotenv";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { resetEnvCacheForTest } from "../../config/env.js";
import {
  AiAnalysisError,
  type ComparisonAnalyzer,
} from "../../infrastructure/ai/openai-analyzer.js";
import { closeDatabasePool, getDatabasePool } from "../../infrastructure/database/pool.js";
import { applyMigrationsToTestDb, getSafeTestDatabaseUrl } from "../../test/test-db.js";
import { hashPassword } from "../auth/password.js";
import { retryComparison, startComparison } from "./comparison.service.js";
import { computeDeterministicDiff } from "./diff.js";
import { validateDetectedChangesEvidence } from "./evidence-validator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../../../.env"), quiet: true });

function extractCookie(headers: string[] | undefined, name: string): string | null {
  if (!headers) return null;
  const hit = headers.find((c) => c.startsWith(`${name}=`));
  if (!hit) return null;
  const raw = hit.slice(name.length + 1).split(";")[0];
  return raw ? decodeURIComponent(raw) : null;
}

describe("Phase 3: deterministic diff, evidence validation, AI retries, and permissions", () => {
  const runTag = randomUUID().slice(0, 8);
  const testPassword = `CompTest!-${randomUUID()}`;
  let alphaV1Text = "";
  let alphaV2Text = "";
  let alphaOrgId = "";
  let betaOrgId = "";
  let alphaProjectId = "";
  let betaProjectId = "";
  let alphaV1Id = "";
  let alphaV2Id = "";
  let betaV1Id = "";
  let alphaDesignerId = "";
  let app: ReturnType<typeof createApp>;

  const emails = {
    alphaDesigner: `p3-ad-${runTag}@alpha.test`,
    alphaReviewer: `p3-ar-${runTag}@alpha.test`,
    alphaMarketing: `p3-am-${runTag}@alpha.test`,
    betaReviewer: `p3-br-${runTag}@beta.test`,
  };

  async function loginAs(email: string) {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: testPassword });
    expect(res.status).toBe(200);
    const setCookies = res.headers["set-cookie"] as string[] | undefined;
    return {
      sessionCookie: `futeone_session=${extractCookie(setCookies, "futeone_session")}`,
      csrfToken: extractCookie(setCookies, "futeone_csrf")!,
    };
  }

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.DATABASE_URL = getSafeTestDatabaseUrl();
    process.env.COOKIE_SECURE = "false";
    process.env.ALLOWED_ORIGINS = "http://localhost:3000";
    resetEnvCacheForTest();

    await applyMigrationsToTestDb();

    alphaV1Text = await fs.readFile(
      path.resolve(__dirname, "../../../sample-briefs/alpha-cedar-heights-v1.txt"),
      "utf8",
    );
    alphaV2Text = await fs.readFile(
      path.resolve(__dirname, "../../../sample-briefs/alpha-cedar-heights-v2.txt"),
      "utf8",
    );
    const betaV1Text = await fs.readFile(
      path.resolve(__dirname, "../../../sample-briefs/beta-maple-court-v1.txt"),
      "utf8",
    );

    const pool = getDatabasePool();
    alphaOrgId = (
      await pool.query<{ id: string }>(
        "INSERT INTO organisations (name, slug) VALUES ($1, $2) RETURNING id",
        ["Alpha P3", `p3-alpha-${runTag}`],
      )
    ).rows[0]!.id;
    betaOrgId = (
      await pool.query<{ id: string }>(
        "INSERT INTO organisations (name, slug) VALUES ($1, $2) RETURNING id",
        ["Beta P3", `p3-beta-${runTag}`],
      )
    ).rows[0]!.id;

    alphaProjectId = (
      await pool.query<{ id: string }>(
        "INSERT INTO projects (organisation_id, name, slug) VALUES ($1, $2, $3) RETURNING id",
        [alphaOrgId, "Cedar Heights", "cedar-heights"],
      )
    ).rows[0]!.id;
    betaProjectId = (
      await pool.query<{ id: string }>(
        "INSERT INTO projects (organisation_id, name, slug) VALUES ($1, $2, $3) RETURNING id",
        [betaOrgId, "Maple Court", "maple-court"],
      )
    ).rows[0]!.id;

    const passwordHash = await hashPassword(testPassword);
    const userRows: Array<{
      org: string;
      email: string;
      name: string;
      role: UserRole;
      key: string;
    }> = [
      {
        org: alphaOrgId,
        email: emails.alphaDesigner,
        name: "Alpha Designer",
        role: "DESIGNER",
        key: "ad",
      },
      {
        org: alphaOrgId,
        email: emails.alphaReviewer,
        name: "Alpha Reviewer",
        role: "REVIEWER",
        key: "ar",
      },
      {
        org: alphaOrgId,
        email: emails.alphaMarketing,
        name: "Alpha Marketing",
        role: "MARKETING",
        key: "am",
      },
      {
        org: betaOrgId,
        email: emails.betaReviewer,
        name: "Beta Reviewer",
        role: "REVIEWER",
        key: "br",
      },
    ];
    let betaReviewerId = "";
    for (const u of userRows) {
      const inserted = await pool.query<{ id: string }>(
        `INSERT INTO users (organisation_id, email, display_name, password_hash, role)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [u.org, u.email, u.name, passwordHash, u.role],
      );
      if (u.key === "ad") alphaDesignerId = inserted.rows[0]!.id;
      if (u.key === "br") betaReviewerId = inserted.rows[0]!.id;
    }

    alphaV1Id = (
      await pool.query<{ id: string }>(
        `INSERT INTO document_versions
           (organisation_id, project_id, version_number, file_name, mime_type, size_bytes, sha256, storage_key, extracted_text, uploaded_by_id)
         VALUES ($1, $2, 1, 'v1.txt', 'text/plain', 100, $3, $4, $5, $6) RETURNING id`,
        [
          alphaOrgId,
          alphaProjectId,
          "1".repeat(64),
          `p3/${runTag}-v1.txt`,
          alphaV1Text.trim(),
          alphaDesignerId,
        ],
      )
    ).rows[0]!.id;

    alphaV2Id = (
      await pool.query<{ id: string }>(
        `INSERT INTO document_versions
           (organisation_id, project_id, version_number, file_name, mime_type, size_bytes, sha256, storage_key, extracted_text, uploaded_by_id)
         VALUES ($1, $2, 2, 'v2.txt', 'text/plain', 100, $3, $4, $5, $6) RETURNING id`,
        [
          alphaOrgId,
          alphaProjectId,
          "2".repeat(64),
          `p3/${runTag}-v2.txt`,
          alphaV2Text.trim(),
          alphaDesignerId,
        ],
      )
    ).rows[0]!.id;

    betaV1Id = (
      await pool.query<{ id: string }>(
        `INSERT INTO document_versions
           (organisation_id, project_id, version_number, file_name, mime_type, size_bytes, sha256, storage_key, extracted_text, uploaded_by_id)
         VALUES ($1, $2, 1, 'beta-v1.txt', 'text/plain', 100, $3, $4, $5, $6) RETURNING id`,
        [
          betaOrgId,
          betaProjectId,
          "3".repeat(64),
          `p3/${runTag}-beta-v1.txt`,
          betaV1Text.trim(),
          betaReviewerId,
        ],
      )
    ).rows[0]!.id;

    app = createApp();
  });

  afterAll(async () => {
    const pool = getDatabasePool();
    const orgIds = [alphaOrgId, betaOrgId].filter(Boolean);
    if (orgIds.length > 0) {
      await pool.query("DELETE FROM detected_changes WHERE organisation_id = ANY($1::uuid[])", [
        orgIds,
      ]);
      await pool.query("DELETE FROM comparisons WHERE organisation_id = ANY($1::uuid[])", [orgIds]);
      await pool.query("DELETE FROM document_versions WHERE organisation_id = ANY($1::uuid[])", [
        orgIds,
      ]);
      await pool.query("DELETE FROM projects WHERE organisation_id = ANY($1::uuid[])", [orgIds]);
      await pool.query("DELETE FROM sessions WHERE organisation_id = ANY($1::uuid[])", [orgIds]);
      await pool.query("DELETE FROM users WHERE organisation_id = ANY($1::uuid[])", [orgIds]);
      await pool.query("DELETE FROM organisations WHERE id = ANY($1::uuid[])", [orgIds]);
    }
    await closeDatabasePool();
  });

  it("diffs Alpha Cedar Heights V1 and V2 deterministically without flagging apartment mix", () => {
    const lines = computeDeterministicDiff(alphaV1Text.trim(), alphaV2Text.trim());
    const unchanged = lines.filter((l) => l.type === "unchanged").map((l) => l.value);
    const removed = lines.filter((l) => l.type === "removed").map((l) => l.value);
    const added = lines.filter((l) => l.type === "added").map((l) => l.value);

    expect(unchanged).toContain("Apartment mix: 2 and 3 BHK.");
    expect(removed).toEqual([
      "Entrance facade: limestone.",
      "Clubhouse area: 1,200 sqm.",
      "Sales gallery opening: 15 March 2027.",
    ]);
    expect(added).toEqual([
      "Entrance facade: terracotta.",
      "Clubhouse area: 1,350 sqm.",
      "Sales gallery opening: 22 March 2027.",
    ]);
  });

  it("rejects hallucinated evidence and unchanged fields from AI output", () => {
    const validation = validateDetectedChangesEvidence(
      {
        summary: "Test",
        changes: [
          {
            field: "Entrance facade",
            changeKind: "MODIFIED",
            oldValue: "limestone",
            newValue: "terracotta",
            evidence: {
              old: "Entrance facade: limestone.",
              new: "Entrance facade: terracotta.",
            },
            affectedDepartments: ["DESIGN", "MARKETING", "MARKETING"],
            suggestedAction: "Update brochure facade renders.",
            impactType: "EXPLICIT",
          },
          {
            field: "Apartment mix",
            changeKind: "MODIFIED",
            oldValue: "2 and 3 BHK",
            newValue: "2 and 3 BHK",
            evidence: {
              old: "Apartment mix: 2 and 3 BHK.",
              new: "Apartment mix: 2 and 3 BHK.",
            },
            affectedDepartments: ["SALES"],
            suggestedAction: "None.",
            impactType: "EXPLICIT",
          },
          {
            field: "Pool size",
            changeKind: "MODIFIED",
            oldValue: "10m",
            newValue: "25m",
            evidence: {
              old: "Swimming pool: 10m.",
              new: "Swimming pool: 25m.",
            },
            affectedDepartments: ["MARKETING"],
            suggestedAction: "Update copy.",
            impactType: "INFERRED",
          },
        ],
      },
      alphaV1Text,
      alphaV2Text,
    );

    expect(validation.validChanges).toHaveLength(1);
    expect(validation.validChanges[0]!.field).toBe("Entrance facade");
    expect(validation.validChanges[0]!.affectedDepartments).toEqual(["DESIGN", "MARKETING"]);
    expect(validation.rejectedCount).toBe(2);

    const diffLines = computeDeterministicDiff(alphaV1Text.trim(), alphaV2Text.trim());
    const unchangedClaim = validateDetectedChangesEvidence(
      {
        summary: "Hallucinated unchanged line",
        changes: [
          {
            field: "Apartment mix",
            changeKind: "MODIFIED",
            oldValue: "2 BHK",
            newValue: "3 BHK",
            evidence: {
              old: "Apartment mix: 2 and 3 BHK.",
              new: "Apartment mix: 2 and 3 BHK.",
            },
            affectedDepartments: ["SALES"],
            suggestedAction: "Should be blocked by diff cross-check.",
            impactType: "EXPLICIT",
          },
        ],
      },
      alphaV1Text,
      alphaV2Text,
      diffLines,
    );
    expect(unchangedClaim.validChanges).toHaveLength(0);
    expect(unchangedClaim.rejectedCount).toBe(1);
  });

  it("exposes safe AI status and supports evidence-checked manual verification fallback", async () => {
    process.env.GROQ_API_KEY = "gsk_super_secret_should_never_leak";
    resetEnvCacheForTest();

    const designer = await loginAs(emails.alphaDesigner);
    const marketing = await loginAs(emails.alphaMarketing);

    const statusRes = await request(app)
      .get("/api/v1/ai/status")
      .set("Cookie", designer.sessionCookie);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.configured).toBe(true);
    expect(statusRes.body.data.provider).toBe("groq");
    expect(statusRes.body.data.manualFallbackAvailable).toBe(true);
    expect(JSON.stringify(statusRes.body)).not.toContain("gsk_super_secret");

    delete process.env.GROQ_API_KEY;
    resetEnvCacheForTest();

    const unconfigured = await request(app)
      .post("/api/v1/comparisons")
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .send({
        projectId: alphaProjectId,
        oldVersionId: alphaV1Id,
        newVersionId: alphaV2Id,
      });
    expect(unconfigured.body.data.status).toBe("FAILED");
    const comparisonId = unconfigured.body.data.id as string;

    const forbiddenManual = await request(app)
      .post(`/api/v1/comparisons/${comparisonId}/manual-changes`)
      .set("Cookie", marketing.sessionCookie)
      .set("x-csrf-token", marketing.csrfToken)
      .send({
        changes: [
          {
            field: "Entrance facade",
            changeKind: "MODIFIED",
            oldValue: "limestone",
            newValue: "terracotta",
            evidence: {
              old: "Entrance facade: limestone.",
              new: "Entrance facade: terracotta.",
            },
            affectedDepartments: ["DESIGN"],
            suggestedAction: "Update renders.",
            impactType: "EXPLICIT",
          },
        ],
      });
    expect(forbiddenManual.status).toBe(403);

    const badManual = await request(app)
      .post(`/api/v1/comparisons/${comparisonId}/manual-changes`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .send({
        changes: [
          {
            field: "Fake field",
            changeKind: "MODIFIED",
            oldValue: "foo",
            newValue: "bar",
            evidence: { old: "nonexistent old", new: "nonexistent new" },
            affectedDepartments: ["DESIGN"],
            suggestedAction: "Should fail.",
            impactType: "EXPLICIT",
          },
        ],
      });
    expect(badManual.status).toBe(400);

    const okManual = await request(app)
      .post(`/api/v1/comparisons/${comparisonId}/manual-changes`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .send({
        summary: "Manually verified facade change.",
        changes: [
          {
            field: "Entrance facade",
            changeKind: "MODIFIED",
            oldValue: "limestone",
            newValue: "terracotta",
            evidence: {
              old: "Entrance facade: limestone.",
              new: "Entrance facade: terracotta.",
            },
            affectedDepartments: ["DESIGN", "MARKETING"],
            suggestedAction: "Update exterior visuals.",
            impactType: "EXPLICIT",
          },
        ],
      });
    expect(okManual.status).toBe(200);
    expect(okManual.body.data.status).toBe("COMPLETED");
    expect(okManual.body.data.aiModel).toBe("manual-verification");
    expect(okManual.body.data.changes).toHaveLength(1);
    expect(okManual.body.data.changes[0].reviewStatus).toBe("PENDING");
    expect(okManual.body.data.changes[0].evidenceVerified).toBe(true);

    await getDatabasePool().query("DELETE FROM detected_changes WHERE comparison_id = $1", [
      comparisonId,
    ]);
    await getDatabasePool().query("DELETE FROM comparisons WHERE id = $1", [comparisonId]);
  });

  it("handles AI failure safely, allows retry, stays idempotent, and hides pending items from Marketing", async () => {
    const timeoutAnalyzer: ComparisonAnalyzer = {
      analyze: vi
        .fn()
        .mockRejectedValue(
          new AiAnalysisError("AI_TIMEOUT", "Simulated timeout. Documents preserved."),
        ),
    };

    const validMockAnalyzer: ComparisonAnalyzer = {
      analyze: vi.fn().mockResolvedValue({
        model: "mock-gpt",
        output: {
          summary: "Three updates detected in Cedar Heights v2.",
          changes: [
            {
              field: "Entrance facade",
              changeKind: "MODIFIED",
              oldValue: "limestone",
              newValue: "terracotta",
              evidence: {
                old: "Entrance facade: limestone.",
                new: "Entrance facade: terracotta.",
              },
              affectedDepartments: ["DESIGN", "MARKETING"],
              suggestedAction: "Refresh brochure exterior renders.",
              impactType: "EXPLICIT",
            },
            {
              field: "Clubhouse area",
              changeKind: "MODIFIED",
              oldValue: "1,200 sqm",
              newValue: "1,350 sqm",
              evidence: {
                old: "Clubhouse area: 1,200 sqm.",
                new: "Clubhouse area: 1,350 sqm.",
              },
              affectedDepartments: ["MARKETING", "SALES"],
              suggestedAction: "Update clubhouse spec sheets and pitch decks.",
              impactType: "EXPLICIT",
            },
            {
              field: "Sales gallery opening",
              changeKind: "MODIFIED",
              oldValue: "15 March 2027",
              newValue: "22 March 2027",
              evidence: {
                old: "Sales gallery opening: 15 March 2027.",
                new: "Sales gallery opening: 22 March 2027.",
              },
              affectedDepartments: ["MARKETING", "SALES"],
              suggestedAction: "Reschedule launch campaign and buyer invites.",
              impactType: "INFERRED",
            },
          ],
        },
      }),
    };

    // First attempt times out -> saved as FAILED without crashing.
    const failed = await startComparison(
      {
        organisationId: alphaOrgId,
        projectId: alphaProjectId,
        oldVersionId: alphaV1Id,
        newVersionId: alphaV2Id,
        createdById: alphaDesignerId,
      },
      timeoutAnalyzer,
    );
    expect(failed.comparison.status).toBe("FAILED");
    expect(failed.comparison.attemptCount).toBe(1);
    expect(failed.comparison.changes).toHaveLength(0);

    // Retry succeeds -> 3 PENDING verified changes persisted.
    const retried = await retryComparison(
      { organisationId: alphaOrgId, comparisonId: failed.comparison.id },
      validMockAnalyzer,
    );
    expect(retried.status).toBe("COMPLETED");
    expect(retried.attemptCount).toBe(2);
    expect(retried.changes).toHaveLength(3);
    expect(retried.changes.every((c) => c.reviewStatus === "PENDING")).toBe(true);
    expect(retried.changes.every((c) => c.evidenceVerified)).toBe(true);
    expect(retried.changes.some((c) => c.impactType === "INFERRED")).toBe(true);

    // Idempotent duplicate request returns existing comparison without calling AI again.
    const secondCall = await startComparison(
      {
        organisationId: alphaOrgId,
        projectId: alphaProjectId,
        oldVersionId: alphaV1Id,
        newVersionId: alphaV2Id,
        createdById: alphaDesignerId,
      },
      validMockAnalyzer,
    );
    expect(secondCall.reused).toBe(true);
    expect(secondCall.comparison.id).toBe(retried.id);
    expect(validMockAnalyzer.analyze).toHaveBeenCalledTimes(1);

    // API RBAC & tenant checks on the saved comparison:
    const marketing = await loginAs(emails.alphaMarketing);
    const reviewer = await loginAs(emails.alphaReviewer);
    const beta = await loginAs(emails.betaReviewer);

    // Marketing cannot see PENDING AI suggestions before approval.
    const marketingView = await request(app)
      .get(`/api/v1/comparisons/${retried.id}`)
      .set("Cookie", marketing.sessionCookie);
    expect(marketingView.status).toBe(200);
    expect(marketingView.body.data.changes).toHaveLength(0);

    // Reviewer can see PENDING changes.
    const reviewerView = await request(app)
      .get(`/api/v1/comparisons/${retried.id}`)
      .set("Cookie", reviewer.sessionCookie);
    expect(reviewerView.status).toBe(200);
    expect(reviewerView.body.data.changes).toHaveLength(3);

    // Beta cannot read Alpha's comparison (404).
    const betaView = await request(app)
      .get(`/api/v1/comparisons/${retried.id}`)
      .set("Cookie", beta.sessionCookie);
    expect(betaView.status).toBe(404);

    // Non-designers cannot create comparisons (403).
    const reviewerCreate = await request(app)
      .post("/api/v1/comparisons")
      .set("Cookie", reviewer.sessionCookie)
      .set("x-csrf-token", reviewer.csrfToken)
      .send({
        projectId: alphaProjectId,
        oldVersionId: alphaV1Id,
        newVersionId: alphaV2Id,
      });
    expect(reviewerCreate.status).toBe(403);

    // Cross-tenant version pairing rejected (404).
    const designer = await loginAs(emails.alphaDesigner);
    const crossPair = await request(app)
      .post("/api/v1/comparisons")
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .send({
        projectId: alphaProjectId,
        oldVersionId: alphaV1Id,
        newVersionId: betaV1Id,
      });
    expect(crossPair.status).toBe(404);
  });
});
