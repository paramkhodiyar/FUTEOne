import { hasPermission, type UserRole } from "@briefline/contracts";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { resetEnvCacheForTest } from "../../config/env.js";
import { closeDatabasePool, getDatabasePool } from "../../infrastructure/database/pool.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { errorHandler } from "../../middleware/error-handler.js";
import { findOrganisationByTenant } from "../organisations/organisation.repository.js";
import { hashPassword } from "./password.js";
import { hashSessionToken } from "./tokens.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../../../.env"), quiet: true });

function getSafeTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error("TEST_DATABASE_URL must be set to run isolated security tests.");
  }
  const dbName = new URL(url).pathname.replace(/^\//, "");
  if (!dbName.toLowerCase().includes("test")) {
    throw new Error(
      `Refusing to run tests against non-test database "${dbName}". Database name must contain "test".`,
    );
  }
  return url;
}

function extractCookieValue(setCookieHeaders: string[] | undefined, name: string): string | null {
  if (!setCookieHeaders) {
    return null;
  }
  const prefix = `${name}=`;
  const match = setCookieHeaders.find((cookie) => cookie.startsWith(prefix));
  if (!match) {
    return null;
  }
  const valuePart = match.slice(prefix.length).split(";")[0];
  return valuePart ? decodeURIComponent(valuePart) : null;
}

async function applyMigrationsToTestDb(): Promise<void> {
  const pool = getDatabasePool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const migrationsDir = path.resolve(__dirname, "../../../migrations");
  const files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith(".sql")).sort();

  for (const filename of files) {
    const existing = await pool.query("SELECT 1 FROM schema_migrations WHERE filename = $1", [
      filename,
    ]);
    if (existing.rowCount === 0) {
      const sql = await fs.readFile(path.join(migrationsDir, filename), "utf8");
      await pool.query(sql);
      await pool.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [filename]);
    }
  }
}

describe("Phase 1: identity, CSRF, tenant isolation, and RBAC", () => {
  const runTag = randomUUID().slice(0, 8);
  const testPassword = `TestPass!-${randomUUID()}`;
  let alphaOrgId = "";
  let betaOrgId = "";
  let alphaDesignerId = "";
  let betaReviewerId = "";

  const users = {
    alphaDesigner: { email: `ad-${runTag}@alpha.test`, role: "DESIGNER" as UserRole, name: "Alpha Designer" },
    alphaReviewer: { email: `ar-${runTag}@alpha.test`, role: "REVIEWER" as UserRole, name: "Alpha Reviewer" },
    alphaMarketing: { email: `am-${runTag}@alpha.test`, role: "MARKETING" as UserRole, name: "Alpha Marketing" },
    betaReviewer: { email: `br-${runTag}@beta.test`, role: "REVIEWER" as UserRole, name: "Beta Reviewer" },
  };

  let app: express.Express;

  beforeAll(async () => {
    const testDbUrl = getSafeTestDatabaseUrl();
    process.env.NODE_ENV = "test";
    process.env.DATABASE_URL = testDbUrl;
    process.env.ALLOWED_ORIGINS = "http://localhost:3000";
    process.env.COOKIE_SECURE = "false";
    resetEnvCacheForTest();

    await applyMigrationsToTestDb();

    const pool = getDatabasePool();
    const alphaOrg = await pool.query<{ id: string }>(
      `INSERT INTO organisations (name, slug, settings)
       VALUES ($1, $2, $3::jsonb)
       RETURNING id`,
      ["Test Alpha Org", `test-alpha-${runTag}`, JSON.stringify({ tagline: "Alpha test" })],
    );
    const betaOrg = await pool.query<{ id: string }>(
      `INSERT INTO organisations (name, slug, settings)
       VALUES ($1, $2, $3::jsonb)
       RETURNING id`,
      ["Test Beta Org", `test-beta-${runTag}`, JSON.stringify({ tagline: "Beta test" })],
    );
    alphaOrgId = alphaOrg.rows[0]!.id;
    betaOrgId = betaOrg.rows[0]!.id;

    const passwordHash = await hashPassword(testPassword);

    for (const [key, user] of Object.entries(users)) {
      const orgId = key.startsWith("alpha") ? alphaOrgId : betaOrgId;
      const inserted = await pool.query<{ id: string }>(
        `INSERT INTO users (organisation_id, email, display_name, password_hash, role)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [orgId, user.email, user.name, passwordHash, user.role],
      );
      if (key === "alphaDesigner") {
        alphaDesignerId = inserted.rows[0]!.id;
      }
      if (key === "betaReviewer") {
        betaReviewerId = inserted.rows[0]!.id;
      }
    }

    app = createApp();
  });

  afterAll(async () => {
    const pool = getDatabasePool();
    if (alphaOrgId || betaOrgId) {
      await pool.query("DELETE FROM sessions WHERE organisation_id = ANY($1::uuid[])", [
        [alphaOrgId, betaOrgId].filter(Boolean),
      ]);
      await pool.query("DELETE FROM users WHERE organisation_id = ANY($1::uuid[])", [
        [alphaOrgId, betaOrgId].filter(Boolean),
      ]);
      await pool.query("DELETE FROM organisations WHERE id = ANY($1::uuid[])", [
        [alphaOrgId, betaOrgId].filter(Boolean),
      ]);
    }
    await closeDatabasePool();
  });

  it("rejects unauthenticated requests to protected endpoints", async () => {
    const me = await request(app).get("/api/v1/auth/me");
    expect(me.status).toBe(401);

    const org = await request(app).get("/api/v1/organisation");
    expect(org.status).toBe(401);
  });

  it("returns identical generic 401 errors for unknown email and wrong password", async () => {
    const unknown = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: `nobody-${runTag}@alpha.test`, password: testPassword });
    const wrongPass = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: users.alphaDesigner.email, password: "wrong-password-123" });

    expect(unknown.status).toBe(401);
    expect(wrongPass.status).toBe(401);
    expect(unknown.body.error.message).toBe(wrongPass.body.error.message);
  });

  it("logs in all four seeded-role fixtures with HttpOnly cookie and without exposing secrets", async () => {
    for (const [key, user] of Object.entries(users)) {
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: user.email, password: testPassword });

      expect(loginRes.status).toBe(200);
      const setCookies = loginRes.headers["set-cookie"] as string[] | undefined;
      const sessionCookieHeader = setCookies?.find((c) => c.startsWith("briefline_session="));
      expect(sessionCookieHeader).toContain("HttpOnly");
      expect(sessionCookieHeader).toContain("SameSite=Lax");

      const serialized = JSON.stringify(loginRes.body);
      expect(serialized).not.toContain("passwordHash");
      expect(serialized).not.toContain("password_hash");
      expect(serialized).not.toContain("tokenHash");
      expect(serialized).not.toContain("csrfToken");

      const expectedOrgId = key.startsWith("alpha") ? alphaOrgId : betaOrgId;
      expect(loginRes.body.data.organisation.id).toBe(expectedOrgId);
      expect(loginRes.body.data.user.role).toBe(user.role);
    }
  });

  it("enforces CSRF and Origin checks on cookie-authenticated mutations and revokes on logout", async () => {
    const agent = request.agent(app);
    const loginRes = await agent
      .post("/api/v1/auth/login")
      .send({ email: users.alphaReviewer.email, password: testPassword });
    expect(loginRes.status).toBe(200);

    const csrfToken = extractCookieValue(
      loginRes.headers["set-cookie"] as string[] | undefined,
      "briefline_csrf",
    );
    expect(csrfToken).toBeTruthy();

    // Missing CSRF header -> 403
    const noCsrf = await agent.post("/api/v1/auth/logout");
    expect(noCsrf.status).toBe(403);

    // Mismatched CSRF header -> 403
    const badCsrf = await agent.post("/api/v1/auth/logout").set("x-csrf-token", "wrong-token");
    expect(badCsrf.status).toBe(403);

    // Disallowed Origin -> 403
    const badOrigin = await agent
      .post("/api/v1/auth/logout")
      .set("Origin", "https://evil.example")
      .set("x-csrf-token", csrfToken!);
    expect(badOrigin.status).toBe(403);

    // Valid logout -> 200 and session cannot be reused
    const logoutRes = await agent
      .post("/api/v1/auth/logout")
      .set("Origin", "http://localhost:3000")
      .set("x-csrf-token", csrfToken!);
    expect(logoutRes.status).toBe(200);

    const rawSession = extractCookieValue(
      loginRes.headers["set-cookie"] as string[] | undefined,
      "briefline_session",
    );
    const reused = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `briefline_session=${rawSession}`);
    expect(reused.status).toBe(401);
  });

  it("rejects expired sessions", async () => {
    const rawToken = `expired-token-${randomUUID()}-${randomUUID()}`;
    await getDatabasePool().query(
      `INSERT INTO sessions (token_hash, user_id, organisation_id, csrf_token, expires_at)
       VALUES ($1, $2, $3, $4, NOW() - INTERVAL '5 minutes')`,
      [hashSessionToken(rawToken), alphaDesignerId, alphaOrgId, "c".repeat(32)],
    );

    const res = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `briefline_session=${rawToken}`);
    expect(res.status).toBe(401);
  });

  it("enforces tenant isolation in API responses, repository queries, and DB composite FKs", async () => {
    const agent = request.agent(app);
    await agent
      .post("/api/v1/auth/login")
      .send({ email: users.alphaMarketing.email, password: testPassword });

    // Attempting to spoof Beta org via header or query must still return Alpha org.
    const orgRes = await agent
      .get(`/api/v1/organisation?organisationId=${betaOrgId}`)
      .set("x-organisation-id", betaOrgId);
    expect(orgRes.status).toBe(200);
    expect(orgRes.body.data.id).toBe(alphaOrgId);

    // Direct cross-tenant repository lookup returns null (404 semantics).
    const crossTenant = await findOrganisationByTenant(alphaOrgId, betaOrgId);
    expect(crossTenant).toBeNull();

    // Database composite FK blocks pairing Alpha user with Beta organisation.
    await expect(
      getDatabasePool().query(
        `INSERT INTO sessions (token_hash, user_id, organisation_id, csrf_token, expires_at)
         VALUES ($1, $2, $3, $4, NOW() + INTERVAL '1 hour')`,
        [hashSessionToken(`fk-${randomUUID()}`), betaReviewerId, alphaOrgId, "d".repeat(32)],
      ),
    ).rejects.toThrow();
  });

  it("enforces central RBAC permissions at route boundaries", async () => {
    expect(hasPermission("DESIGNER", "document:upload")).toBe(true);
    expect(hasPermission("DESIGNER", "change:approve")).toBe(false);
    expect(hasPermission("REVIEWER", "change:approve")).toBe(true);
    expect(hasPermission("REVIEWER", "document:upload")).toBe(false);
    expect(hasPermission("MARKETING", "document:upload")).toBe(false);
    expect(hasPermission("MARKETING", "change:approve")).toBe(false);
    expect(hasPermission("SALES", "document:upload")).toBe(false);
    expect(hasPermission("SALES", "change:read_approved")).toBe(true);

    // Isolated test-only router verifying middleware enforcement (never mounted in prod app).
    const rbacApp = express();
    rbacApp.use(cookieParser());
    rbacApp.post("/test-approve", authenticate, requirePermission("change:approve"), (_req, res) => {
      res.json({ ok: true });
    });
    rbacApp.post("/test-upload", authenticate, requirePermission("document:upload"), (_req, res) => {
      res.json({ ok: true });
    });
    rbacApp.use(errorHandler);

    const designerLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: users.alphaDesigner.email, password: testPassword });
    const designerCookie = extractCookieValue(
      designerLogin.headers["set-cookie"] as string[] | undefined,
      "briefline_session",
    );

    const marketingLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: users.alphaMarketing.email, password: testPassword });
    const marketingCookie = extractCookieValue(
      marketingLogin.headers["set-cookie"] as string[] | undefined,
      "briefline_session",
    );

    const reviewerLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: users.alphaReviewer.email, password: testPassword });
    const reviewerCookie = extractCookieValue(
      reviewerLogin.headers["set-cookie"] as string[] | undefined,
      "briefline_session",
    );

    const designerApprove = await request(rbacApp)
      .post("/test-approve")
      .set("Cookie", `briefline_session=${designerCookie}`);
    expect(designerApprove.status).toBe(403);

    const marketingUpload = await request(rbacApp)
      .post("/test-upload")
      .set("Cookie", `briefline_session=${marketingCookie}`);
    expect(marketingUpload.status).toBe(403);

    const reviewerApprove = await request(rbacApp)
      .post("/test-approve")
      .set("Cookie", `briefline_session=${reviewerCookie}`);
    expect(reviewerApprove.status).toBe(200);
  });
});
