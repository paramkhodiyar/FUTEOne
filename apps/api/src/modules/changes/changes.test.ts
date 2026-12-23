import type { UserRole } from "@futeone/contracts";
import dotenv from "dotenv";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { resetEnvCacheForTest } from "../../config/env.js";
import { closeDatabasePool, getDatabasePool } from "../../infrastructure/database/pool.js";
import { applyMigrationsToTestDb, getSafeTestDatabaseUrl } from "../../test/test-db.js";
import { hashPassword } from "../auth/password.js";
import { escapeCsvCell } from "./change.service.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../../../.env"), quiet: true });

function extractCookie(headers: string[] | undefined, name: string): string | null {
  if (!headers) return null;
  const hit = headers.find((c) => c.startsWith(`${name}=`));
  if (!hit) return null;
  const raw = hit.slice(name.length + 1).split(";")[0];
  return raw ? decodeURIComponent(raw) : null;
}

describe("Phase 4: approvals, atomic transitions, audit log, and department feeds", () => {
  const runTag = randomUUID().slice(0, 8);
  const testPassword = `ReviewTest!-${randomUUID()}`;
  let alphaOrgId = "";
  let betaOrgId = "";
  let alphaProjectId = "";
  let alphaComparisonId = "";
  let marketingChangeId = "";
  let designOnlyChangeId = "";
  let rejectedChangeId = "";
  let betaReviewerId = "";
  let app: ReturnType<typeof createApp>;

  const emails = {
    alphaDesigner: `p4-ad-${runTag}@alpha.test`,
    alphaReviewer: `p4-ar-${runTag}@alpha.test`,
    alphaMarketing: `p4-am-${runTag}@alpha.test`,
    betaReviewer: `p4-br-${runTag}@beta.test`,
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

    const pool = getDatabasePool();
    alphaOrgId = (
      await pool.query<{ id: string }>(
        "INSERT INTO organisations (name, slug, settings) VALUES ($1, $2, $3::jsonb) RETURNING id",
        ["Alpha P4", `p4-alpha-${runTag}`, JSON.stringify({ requireDecisionComment: true })],
      )
    ).rows[0]!.id;
    betaOrgId = (
      await pool.query<{ id: string }>(
        "INSERT INTO organisations (name, slug, settings) VALUES ($1, $2, $3::jsonb) RETURNING id",
        ["Beta P4", `p4-beta-${runTag}`, JSON.stringify({ requireDecisionComment: true })],
      )
    ).rows[0]!.id;

    alphaProjectId = (
      await pool.query<{ id: string }>(
        "INSERT INTO projects (organisation_id, name, slug) VALUES ($1, $2, $3) RETURNING id",
        [alphaOrgId, "Cedar Heights", "cedar-heights"],
      )
    ).rows[0]!.id;

    const passwordHash = await hashPassword(testPassword);
    const users: Array<{ org: string; email: string; name: string; role: UserRole; key: string }> =
      [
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

    let alphaDesignerId = "";
    for (const u of users) {
      const id = (
        await pool.query<{ id: string }>(
          `INSERT INTO users (organisation_id, email, display_name, password_hash, role)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [u.org, u.email, u.name, passwordHash, u.role],
        )
      ).rows[0]!.id;
      if (u.key === "ad") alphaDesignerId = id;
      if (u.key === "br") betaReviewerId = id;
    }

    const v1Id = (
      await pool.query<{ id: string }>(
        `INSERT INTO document_versions
           (organisation_id, project_id, version_number, file_name, mime_type, size_bytes, sha256, storage_key, extracted_text, uploaded_by_id)
         VALUES ($1, $2, 1, 'v1.txt', 'text/plain', 50, $3, $4, 'Entrance facade: limestone.', $5) RETURNING id`,
        [alphaOrgId, alphaProjectId, "1".repeat(64), `p4/${runTag}-v1.txt`, alphaDesignerId],
      )
    ).rows[0]!.id;

    const v2Id = (
      await pool.query<{ id: string }>(
        `INSERT INTO document_versions
           (organisation_id, project_id, version_number, file_name, mime_type, size_bytes, sha256, storage_key, extracted_text, uploaded_by_id)
         VALUES ($1, $2, 2, 'v2.txt', 'text/plain', 50, $3, $4, 'Entrance facade: terracotta.', $5) RETURNING id`,
        [alphaOrgId, alphaProjectId, "2".repeat(64), `p4/${runTag}-v2.txt`, alphaDesignerId],
      )
    ).rows[0]!.id;

    alphaComparisonId = (
      await pool.query<{ id: string }>(
        `INSERT INTO comparisons (organisation_id, project_id, old_version_id, new_version_id, status, summary, created_by_id)
         VALUES ($1, $2, $3, $4, 'COMPLETED', 'Test comparison', $5) RETURNING id`,
        [alphaOrgId, alphaProjectId, v1Id, v2Id, alphaDesignerId],
      )
    ).rows[0]!.id;

    marketingChangeId = (
      await pool.query<{ id: string }>(
        `INSERT INTO detected_changes
           (organisation_id, project_id, comparison_id, field, change_kind, old_value, new_value, evidence_old, evidence_new, evidence_verified, affected_departments, suggested_action, impact_type, review_status)
         VALUES ($1, $2, $3, 'Entrance facade', 'MODIFIED', 'limestone', 'terracotta', 'Entrance facade: limestone.', 'Entrance facade: terracotta.', TRUE, ARRAY['DESIGN', 'MARKETING'], 'Update brochure renders.', 'EXPLICIT', 'PENDING')
         RETURNING id`,
        [alphaOrgId, alphaProjectId, alphaComparisonId],
      )
    ).rows[0]!.id;

    designOnlyChangeId = (
      await pool.query<{ id: string }>(
        `INSERT INTO detected_changes
           (organisation_id, project_id, comparison_id, field, change_kind, old_value, new_value, evidence_old, evidence_new, evidence_verified, affected_departments, suggested_action, impact_type, review_status)
         VALUES ($1, $2, $3, 'Service shaft', 'MODIFIED', 'east', 'west', 'old', 'new', TRUE, ARRAY['DESIGN'], 'Update CAD.', 'EXPLICIT', 'PENDING')
         RETURNING id`,
        [alphaOrgId, alphaProjectId, alphaComparisonId],
      )
    ).rows[0]!.id;

    rejectedChangeId = (
      await pool.query<{ id: string }>(
        `INSERT INTO detected_changes
           (organisation_id, project_id, comparison_id, field, change_kind, old_value, new_value, evidence_old, evidence_new, evidence_verified, affected_departments, suggested_action, impact_type, review_status)
         VALUES ($1, $2, $3, 'Opening date', 'MODIFIED', '15 March', '22 March', 'old', 'new', TRUE, ARRAY['MARKETING', 'SALES'], 'Hold campaign.', 'INFERRED', 'PENDING')
         RETURNING id`,
        [alphaOrgId, alphaProjectId, alphaComparisonId],
      )
    ).rows[0]!.id;

    app = createApp();
  });

  afterAll(async () => {
    const pool = getDatabasePool();
    const orgIds = [alphaOrgId, betaOrgId].filter(Boolean);
    if (orgIds.length > 0) {
      await pool.query("DELETE FROM audit_logs WHERE organisation_id = ANY($1::uuid[])", [orgIds]);
      await pool.query("DELETE FROM review_decisions WHERE organisation_id = ANY($1::uuid[])", [
        orgIds,
      ]);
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

  it("blocks non-reviewers, missing CSRF, and cross-tenant actors", async () => {
    const designer = await loginAs(emails.alphaDesigner);
    const marketing = await loginAs(emails.alphaMarketing);
    const reviewer = await loginAs(emails.alphaReviewer);
    const beta = await loginAs(emails.betaReviewer);

    const noCsrf = await request(app)
      .post(`/api/v1/changes/${marketingChangeId}/approve`)
      .set("Cookie", reviewer.sessionCookie)
      .send({ comment: "Looks good" });
    expect(noCsrf.status).toBe(403);

    const designerApprove = await request(app)
      .post(`/api/v1/changes/${marketingChangeId}/approve`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .send({ comment: "Self approve" });
    expect(designerApprove.status).toBe(403);

    const marketingReject = await request(app)
      .post(`/api/v1/changes/${marketingChangeId}/reject`)
      .set("Cookie", marketing.sessionCookie)
      .set("x-csrf-token", marketing.csrfToken)
      .send({ comment: "Not allowed" });
    expect(marketingReject.status).toBe(403);

    const betaCrossApprove = await request(app)
      .post(`/api/v1/changes/${marketingChangeId}/approve`)
      .set("Cookie", beta.sessionCookie)
      .set("x-csrf-token", beta.csrfToken)
      .send({ comment: "Cross tenant" });
    expect(betaCrossApprove.status).toBe(404);

    const betaCrossRead = await request(app)
      .get(`/api/v1/changes/${marketingChangeId}`)
      .set("Cookie", beta.sessionCookie);
    expect(betaCrossRead.status).toBe(404);

    const emptyComment = await request(app)
      .post(`/api/v1/changes/${marketingChangeId}/approve`)
      .set("Cookie", reviewer.sessionCookie)
      .set("x-csrf-token", reviewer.csrfToken)
      .send({ comment: "   " });
    expect(emptyComment.status).toBe(400);

    await expect(
      getDatabasePool().query(
        `INSERT INTO review_decisions (organisation_id, change_id, reviewer_id, decision, comment)
         VALUES ($1, $2, $3, 'APPROVED', 'FK violation')`,
        [alphaOrgId, marketingChangeId, betaReviewerId],
      ),
    ).rejects.toThrow();
  });

  it("handles concurrent approve/reject atomically so only one decision succeeds", async () => {
    const reviewer = await loginAs(emails.alphaReviewer);

    const [first, second] = await Promise.all([
      request(app)
        .post(`/api/v1/changes/${marketingChangeId}/approve`)
        .set("Cookie", reviewer.sessionCookie)
        .set("x-csrf-token", reviewer.csrfToken)
        .send({ comment: "Approved for launch assets." }),
      request(app)
        .post(`/api/v1/changes/${marketingChangeId}/reject`)
        .set("Cookie", reviewer.sessionCookie)
        .set("x-csrf-token", reviewer.csrfToken)
        .send({ comment: "Competing rejection." }),
    ]);

    const statuses = [first.status, second.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const decisionRows = await getDatabasePool().query(
      "SELECT id FROM review_decisions WHERE organisation_id = $1 AND change_id = $2",
      [alphaOrgId, marketingChangeId],
    );
    expect(decisionRows.rowCount).toBe(1);
  });

  it("filters feeds by approval status and department while retaining audit history", async () => {
    const reviewer = await loginAs(emails.alphaReviewer);
    const marketing = await loginAs(emails.alphaMarketing);

    // Ensure marketingChangeId is APPROVED for downstream assertions
    await getDatabasePool().query(
      `UPDATE detected_changes SET review_status = 'APPROVED' WHERE id = $1`,
      [marketingChangeId],
    );

    const approveDesign = await request(app)
      .post(`/api/v1/changes/${designOnlyChangeId}/approve`)
      .set("Cookie", reviewer.sessionCookie)
      .set("x-csrf-token", reviewer.csrfToken)
      .send({ comment: "Internal design adjustment approved." });
    expect(approveDesign.status).toBe(200);

    const rejectOpening = await request(app)
      .post(`/api/v1/changes/${rejectedChangeId}/reject`)
      .set("Cookie", reviewer.sessionCookie)
      .set("x-csrf-token", reviewer.csrfToken)
      .send({ comment: "Opening date remains unchanged pending exec sign-off." });
    expect(rejectOpening.status).toBe(200);
    expect(rejectOpening.body.data.decisions).toHaveLength(1);
    expect(rejectOpening.body.data.decisions[0].decision).toBe("REJECTED");

    // Marketing only sees APPROVED changes affecting MARKETING.
    const marketingFeed = await request(app)
      .get("/api/v1/changes")
      .set("Cookie", marketing.sessionCookie);
    expect(marketingFeed.status).toBe(200);
    expect(marketingFeed.body.data.map((c: { id: string }) => c.id)).toEqual([marketingChangeId]);

    // Marketing requesting pending or rejected explicitly receives empty list.
    const marketingPending = await request(app)
      .get("/api/v1/changes?status=PENDING")
      .set("Cookie", marketing.sessionCookie);
    expect(marketingPending.status).toBe(200);
    expect(marketingPending.body.data).toHaveLength(0);

    const marketingRejected = await request(app)
      .get(`/api/v1/changes/${rejectedChangeId}`)
      .set("Cookie", marketing.sessionCookie);
    expect(marketingRejected.status).toBe(404);

    // Audit log is tenant-scoped and Reviewer-only.
    const marketingAudit = await request(app)
      .get("/api/v1/audit")
      .set("Cookie", marketing.sessionCookie);
    expect(marketingAudit.status).toBe(403);

    const reviewerAudit = await request(app)
      .get("/api/v1/audit")
      .set("Cookie", reviewer.sessionCookie);
    expect(reviewerAudit.status).toBe(200);
    expect(reviewerAudit.body.data.length).toBeGreaterThanOrEqual(3);
  });

  it("exports filtered CSV respecting RBAC, tenant isolation, and formula escaping", async () => {
    const reviewer = await loginAs(emails.alphaReviewer);
    const marketing = await loginAs(emails.alphaMarketing);
    const beta = await loginAs(emails.betaReviewer);

    const reviewerCsv = await request(app)
      .get("/api/v1/changes/export")
      .set("Cookie", reviewer.sessionCookie);
    expect(reviewerCsv.status).toBe(200);
    expect(reviewerCsv.headers["content-type"]).toContain("text/csv");
    expect(reviewerCsv.headers["content-disposition"]).toContain("attachment;");
    expect(reviewerCsv.headers["x-content-type-options"]).toBe("nosniff");
    expect(reviewerCsv.text).toContain("Entrance facade");
    expect(reviewerCsv.text).toContain("REJECTED");
    expect(reviewerCsv.text).toContain("Opening date remains unchanged pending exec sign-off.");

    const marketingCsv = await request(app)
      .get("/api/v1/changes/export")
      .set("Cookie", marketing.sessionCookie);
    expect(marketingCsv.status).toBe(200);
    expect(marketingCsv.text).toContain("Entrance facade");
    expect(marketingCsv.text).not.toContain("REJECTED");
    expect(marketingCsv.text).not.toContain("PENDING");

    const betaCsv = await request(app)
      .get("/api/v1/changes/export")
      .set("Cookie", beta.sessionCookie);
    expect(betaCsv.status).toBe(200);
    expect(betaCsv.text).not.toContain("Entrance facade");

    expect(escapeCsvCell("=SUM(A1:A2)")).toBe(`"'=SUM(A1:A2)"`);
    expect(escapeCsvCell(`He said "hi"`)).toBe(`"He said ""hi"""`);
  });

  it("links corrected versions to rejected changes and archives them once approved", async () => {
    const designer = await loginAs(emails.alphaDesigner);
    const reviewer = await loginAs(emails.alphaReviewer);
    const marketing = await loginAs(emails.alphaMarketing);

    // Ensure a valid version exists in alphaProjectId (v2 is already seeded in beforeAll)
    const vRes = await getDatabasePool().query<{ id: string }>(
      `SELECT id FROM document_versions WHERE organisation_id = $1 AND project_id = $2 LIMIT 1`,
      [alphaOrgId, alphaProjectId],
    );
    const versionId = vRes.rows[0]!.id;

    // Marketing cannot resolve or close rejected changes.
    const mktResolve = await request(app)
      .post(`/api/v1/changes/${rejectedChangeId}/resolve`)
      .set("Cookie", marketing.sessionCookie)
      .set("x-csrf-token", marketing.csrfToken)
      .send({ versionId });
    expect(mktResolve.status).toBe(403);

    const mktClose = await request(app)
      .post(`/api/v1/changes/${rejectedChangeId}/close`)
      .set("Cookie", marketing.sessionCookie)
      .set("x-csrf-token", marketing.csrfToken)
      .send({ comment: "nope" });
    expect(mktClose.status).toBe(403);

    // Designer links corrected version to rejected change with P1 priority and note.
    const resolveRes = await request(app)
      .post(`/api/v1/changes/${rejectedChangeId}/resolve`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .send({ versionId, priority: 1, note: "Corrected per permit constraint." });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.resolvedByVersionId).toBe(versionId);
    expect(resolveRes.body.data.priority).toBe(1);
    expect(resolveRes.body.data.designerNote).toBe("Corrected per permit constraint.");
    expect(resolveRes.body.data.closedAt).toBeNull();

    // Appears in Reapprovals queue (priority-sorted), not New approvals queue.
    const reapprovalQueue = await request(app)
      .get("/api/v1/changes?queue=reapproval&sort=priority")
      .set("Cookie", reviewer.sessionCookie);
    expect(reapprovalQueue.status).toBe(200);
    expect(reapprovalQueue.body.data.map((c: { id: string }) => c.id)).toContain(rejectedChangeId);

    const newQueue = await request(app)
      .get("/api/v1/changes?queue=new")
      .set("Cookie", reviewer.sessionCookie);
    expect(newQueue.body.data.map((c: { id: string }) => c.id)).not.toContain(rejectedChangeId);

    // Appears in open rework list, not archived.
    const openList = await request(app)
      .get("/api/v1/changes?status=REJECTED&archived=false")
      .set("Cookie", designer.sessionCookie);
    expect(openList.status).toBe(200);
    expect(openList.body.data.map((c: { id: string }) => c.id)).toContain(rejectedChangeId);

    // Designer cannot close/archive without Reviewer approval.
    const designerClose = await request(app)
      .post(`/api/v1/changes/${rejectedChangeId}/close`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .send({ comment: "trying to close" });
    expect(designerClose.status).toBe(403);

    // Reviewer approves fix and archives.
    const closeRes = await request(app)
      .post(`/api/v1/changes/${rejectedChangeId}/close`)
      .set("Cookie", reviewer.sessionCookie)
      .set("x-csrf-token", reviewer.csrfToken)
      .send({ comment: "Verified in revised brief and closed." });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.closedAt).toBeTruthy();

    // Now appears only in archive.
    const openAfter = await request(app)
      .get("/api/v1/changes?status=REJECTED&archived=false")
      .set("Cookie", designer.sessionCookie);
    expect(openAfter.body.data.map((c: { id: string }) => c.id)).not.toContain(rejectedChangeId);

    const archivedAfter = await request(app)
      .get("/api/v1/changes?status=REJECTED&archived=true")
      .set("Cookie", designer.sessionCookie);
    expect(archivedAfter.body.data.map((c: { id: string }) => c.id)).toContain(rejectedChangeId);
  });

  it("lets Designers update priority on open changes and blocks Marketing", async () => {
    const designer = await loginAs(emails.alphaDesigner);
    const marketing = await loginAs(emails.alphaMarketing);

    const openPending = await request(app)
      .post(`/api/v1/changes/${marketingChangeId}/approve`)
      .set("Cookie", marketing.sessionCookie);
    expect(openPending.status).toBe(403);

    await getDatabasePool().query(
      `UPDATE detected_changes SET review_status = 'PENDING', closed_at = NULL WHERE id = $1`,
      [designOnlyChangeId],
    );

    const mktPriority = await request(app)
      .patch(`/api/v1/changes/${designOnlyChangeId}/priority`)
      .set("Cookie", marketing.sessionCookie)
      .set("x-csrf-token", marketing.csrfToken)
      .send({ priority: 1 });
    expect(mktPriority.status).toBe(403);

    const designerPriority = await request(app)
      .patch(`/api/v1/changes/${designOnlyChangeId}/priority`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .send({ priority: 1 });
    expect(designerPriority.status).toBe(200);
    expect(designerPriority.body.data.priority).toBe(1);
  });
});
