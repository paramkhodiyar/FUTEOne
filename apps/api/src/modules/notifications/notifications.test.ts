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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../../../.env"), quiet: true });

function extractCookie(headers: string[] | undefined, name: string): string | null {
  if (!headers) return null;
  const hit = headers.find((c) => c.startsWith(`${name}=`));
  if (!hit) return null;
  const raw = hit.slice(name.length + 1).split(";")[0];
  return raw ? decodeURIComponent(raw) : null;
}

describe("Phase 5: transactional notifications, read state, and dashboard KPIs", () => {
  const runTag = randomUUID().slice(0, 8);
  const testPassword = `NotifyTest!-${randomUUID()}`;
  let alphaOrgId = "";
  let betaOrgId = "";
  let approveChangeId = "";
  let rejectChangeId = "";
  let app: ReturnType<typeof createApp>;

  const emails = {
    alphaDesigner: `p5-ad-${runTag}@alpha.test`,
    alphaReviewer: `p5-ar-${runTag}@alpha.test`,
    alphaMarketing: `p5-am-${runTag}@alpha.test`,
    betaReviewer: `p5-br-${runTag}@beta.test`,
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
        ["Alpha P5", `p5-alpha-${runTag}`, JSON.stringify({ requireDecisionComment: true })],
      )
    ).rows[0]!.id;
    betaOrgId = (
      await pool.query<{ id: string }>(
        "INSERT INTO organisations (name, slug, settings) VALUES ($1, $2, $3::jsonb) RETURNING id",
        ["Beta P5", `p5-beta-${runTag}`, JSON.stringify({ requireDecisionComment: true })],
      )
    ).rows[0]!.id;

    const alphaProjectId = (
      await pool.query<{ id: string }>(
        "INSERT INTO projects (organisation_id, name, slug) VALUES ($1, $2, $3) RETURNING id",
        [alphaOrgId, "Cedar Heights", "cedar-heights"],
      )
    ).rows[0]!.id;

    const passwordHash = await hashPassword(testPassword);
    const userDefs: Array<{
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

    let alphaDesignerId = "";
    for (const u of userDefs) {
      const id = (
        await pool.query<{ id: string }>(
          `INSERT INTO users (organisation_id, email, display_name, password_hash, role)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [u.org, u.email, u.name, passwordHash, u.role],
        )
      ).rows[0]!.id;
      if (u.key === "ad") alphaDesignerId = id;
    }

    const v1Id = (
      await pool.query<{ id: string }>(
        `INSERT INTO document_versions
           (organisation_id, project_id, version_number, file_name, mime_type, size_bytes, sha256, storage_key, extracted_text, uploaded_by_id)
         VALUES ($1, $2, 1, 'v1.txt', 'text/plain', 50, $3, $4, 'old', $5) RETURNING id`,
        [alphaOrgId, alphaProjectId, "1".repeat(64), `p5/${runTag}-v1.txt`, alphaDesignerId],
      )
    ).rows[0]!.id;
    const v2Id = (
      await pool.query<{ id: string }>(
        `INSERT INTO document_versions
           (organisation_id, project_id, version_number, file_name, mime_type, size_bytes, sha256, storage_key, extracted_text, uploaded_by_id)
         VALUES ($1, $2, 2, 'v2.txt', 'text/plain', 50, $3, $4, 'new', $5) RETURNING id`,
        [alphaOrgId, alphaProjectId, "2".repeat(64), `p5/${runTag}-v2.txt`, alphaDesignerId],
      )
    ).rows[0]!.id;
    const compId = (
      await pool.query<{ id: string }>(
        `INSERT INTO comparisons (organisation_id, project_id, old_version_id, new_version_id, status, summary, created_by_id)
         VALUES ($1, $2, $3, $4, 'COMPLETED', 'Summary', $5) RETURNING id`,
        [alphaOrgId, alphaProjectId, v1Id, v2Id, alphaDesignerId],
      )
    ).rows[0]!.id;

    approveChangeId = (
      await pool.query<{ id: string }>(
        `INSERT INTO detected_changes
           (organisation_id, project_id, comparison_id, field, change_kind, old_value, new_value, evidence_old, evidence_new, evidence_verified, affected_departments, suggested_action, impact_type, review_status)
         VALUES ($1, $2, $3, 'Clubhouse area', 'MODIFIED', '1,200 sqm', '1,350 sqm', 'old', 'new', TRUE, ARRAY['MARKETING', 'SALES'], 'Update pitch deck.', 'EXPLICIT', 'PENDING')
         RETURNING id`,
        [alphaOrgId, alphaProjectId, compId],
      )
    ).rows[0]!.id;

    rejectChangeId = (
      await pool.query<{ id: string }>(
        `INSERT INTO detected_changes
           (organisation_id, project_id, comparison_id, field, change_kind, old_value, new_value, evidence_old, evidence_new, evidence_verified, affected_departments, suggested_action, impact_type, review_status)
         VALUES ($1, $2, $3, 'Opening date', 'MODIFIED', '15 March', '22 March', 'old', 'new', TRUE, ARRAY['MARKETING'], 'Hold campaign.', 'INFERRED', 'PENDING')
         RETURNING id`,
        [alphaOrgId, alphaProjectId, compId],
      )
    ).rows[0]!.id;

    app = createApp();
  });

  afterAll(async () => {
    const pool = getDatabasePool();
    const orgIds = [alphaOrgId, betaOrgId].filter(Boolean);
    if (orgIds.length > 0) {
      await pool.query("DELETE FROM notifications WHERE organisation_id = ANY($1::uuid[])", [
        orgIds,
      ]);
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

  it("creates notifications only on approval for affected department users and enforces isolation", async () => {
    const reviewer = await loginAs(emails.alphaReviewer);
    const marketing = await loginAs(emails.alphaMarketing);
    const designer = await loginAs(emails.alphaDesigner);
    const beta = await loginAs(emails.betaReviewer);

    const rejectRes = await request(app)
      .post(`/api/v1/changes/${rejectChangeId}/reject`)
      .set("Cookie", reviewer.sessionCookie)
      .set("x-csrf-token", reviewer.csrfToken)
      .send({ comment: "Not moving the opening date." });
    expect(rejectRes.status).toBe(200);

    const marketingAfterReject = await request(app)
      .get("/api/v1/notifications")
      .set("Cookie", marketing.sessionCookie);
    expect(marketingAfterReject.body.data).toHaveLength(0);

    const designerAfterReject = await request(app)
      .get("/api/v1/notifications")
      .set("Cookie", designer.sessionCookie);
    expect(designerAfterReject.body.data).toHaveLength(1);
    expect(designerAfterReject.body.data[0].type).toBe("CHANGE_REJECTED");
    expect(designerAfterReject.body.data[0].body).toContain("Not moving the opening date.");

    const approveRes = await request(app)
      .post(`/api/v1/changes/${approveChangeId}/approve`)
      .set("Cookie", reviewer.sessionCookie)
      .set("x-csrf-token", reviewer.csrfToken)
      .send({ comment: "Approved for brochures and sales decks." });
    expect(approveRes.status).toBe(200);

    const marketingInbox = await request(app)
      .get("/api/v1/notifications")
      .set("Cookie", marketing.sessionCookie);
    expect(marketingInbox.status).toBe(200);
    expect(marketingInbox.body.data).toHaveLength(1);
    const notificationId = marketingInbox.body.data[0].id as string;
    expect(marketingInbox.body.data[0].changeId).toBe(approveChangeId);
    expect(marketingInbox.body.data[0].readAt).toBeNull();

    const designerInbox = await request(app)
      .get("/api/v1/notifications")
      .set("Cookie", designer.sessionCookie);
    expect(designerInbox.body.data).toHaveLength(1);
    expect(designerInbox.body.data[0].type).toBe("CHANGE_REJECTED");

    const betaInbox = await request(app)
      .get("/api/v1/notifications")
      .set("Cookie", beta.sessionCookie);
    expect(betaInbox.body.data).toHaveLength(0);

    const crossRead = await request(app)
      .patch(`/api/v1/notifications/${notificationId}/read`)
      .set("Cookie", beta.sessionCookie)
      .set("x-csrf-token", beta.csrfToken)
      .send({ read: true });
    expect(crossRead.status).toBe(404);

    const unreadBefore = await request(app)
      .get("/api/v1/notifications/unread-count")
      .set("Cookie", marketing.sessionCookie);
    expect(unreadBefore.body.data.count).toBe(1);

    const markRead = await request(app)
      .patch(`/api/v1/notifications/${notificationId}/read`)
      .set("Cookie", marketing.sessionCookie)
      .set("x-csrf-token", marketing.csrfToken)
      .send({ read: true });
    expect(markRead.status).toBe(200);
    expect(markRead.body.data.readAt).toBeTruthy();

    const unreadAfter = await request(app)
      .get("/api/v1/notifications/unread-count")
      .set("Cookie", marketing.sessionCookie);
    expect(unreadAfter.body.data.count).toBe(0);

    const markUnread = await request(app)
      .patch(`/api/v1/notifications/${notificationId}/read`)
      .set("Cookie", marketing.sessionCookie)
      .set("x-csrf-token", marketing.csrfToken)
      .send({ read: false });
    expect(markUnread.status).toBe(200);
    expect(markUnread.body.data.readAt).toBeNull();
  });

  it("returns role-scoped real KPIs from /dashboard", async () => {
    const reviewer = await loginAs(emails.alphaReviewer);
    const marketing = await loginAs(emails.alphaMarketing);

    const reviewerDash = await request(app)
      .get("/api/v1/dashboard")
      .set("Cookie", reviewer.sessionCookie);
    expect(reviewerDash.status).toBe(200);
    expect(reviewerDash.body.data.kpis.projectCount).toBe(1);
    expect(reviewerDash.body.data.kpis.approvedChangeCount).toBe(1);
    expect(reviewerDash.body.data.kpis.rejectedChangeCount).toBe(1);
    expect(reviewerDash.body.data.kpis.pendingReviewCount).toBe(0);

    const marketingDash = await request(app)
      .get("/api/v1/dashboard")
      .set("Cookie", marketing.sessionCookie);
    expect(marketingDash.status).toBe(200);
    expect(marketingDash.body.data.kpis.pendingReviewCount).toBeNull();
    expect(marketingDash.body.data.kpis.rejectedChangeCount).toBeNull();
    expect(marketingDash.body.data.kpis.approvedChangeCount).toBe(1);
    expect(marketingDash.body.data.kpis.unreadAlertCount).toBe(1);
    expect(marketingDash.body.data.recentChanges).toHaveLength(1);
  });

  it("notifies Reviewers when a Designer submits rework for reapproval", async () => {
    const designer = await loginAs(emails.alphaDesigner);
    const reviewer = await loginAs(emails.alphaReviewer);
    const beta = await loginAs(emails.betaReviewer);

    const vRes = await getDatabasePool().query<{ id: string }>(
      `SELECT id FROM document_versions WHERE organisation_id = $1 LIMIT 1`,
      [alphaOrgId],
    );
    const versionId = vRes.rows[0]!.id;

    const resolveRes = await request(app)
      .post(`/api/v1/changes/${rejectChangeId}/resolve`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .send({ versionId, priority: 1, note: "Fixed opening date per leadership note." });
    expect(resolveRes.status).toBe(200);

    const reviewerInbox = await request(app)
      .get("/api/v1/notifications")
      .set("Cookie", reviewer.sessionCookie);
    expect(reviewerInbox.status).toBe(200);
    expect(reviewerInbox.body.data).toHaveLength(1);
    expect(reviewerInbox.body.data[0].type).toBe("REAPPROVAL_REQUESTED");
    expect(reviewerInbox.body.data[0].title).toContain("[P1]");
    expect(reviewerInbox.body.data[0].body).toContain("Fixed opening date per leadership note.");

    const betaInbox = await request(app)
      .get("/api/v1/notifications")
      .set("Cookie", beta.sessionCookie);
    expect(betaInbox.body.data).toHaveLength(0);
  });
});
