import type { UserRole } from "@futeone/contracts";
import dotenv from "dotenv";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { crc32 } from "node:zlib";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { resetEnvCacheForTest } from "../../config/env.js";
import { closeDatabasePool, getDatabasePool } from "../../infrastructure/database/pool.js";
import { applyMigrationsToTestDb, getSafeTestDatabaseUrl } from "../../test/test-db.js";
import { hashPassword } from "../auth/password.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../../../.env"), quiet: true });

function buildMinimalTextPdf(text: string): Buffer {
  const escaped = text.replace(/([()\\])/g, "\\$1");
  const streamContent = `BT\n/F1 12 Tf\n72 720 Td\n(${escaped}) Tj\nET\n`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, "utf8")} >>\nstream\n${streamContent}endstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

function buildMinimalDocx(text: string): Buffer {
  const xmlEscaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const entries = [
    {
      name: "[Content_Types].xml",
      data: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
          "</Types>",
        "utf8",
      ),
    },
    {
      name: "_rels/.rels",
      data: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
          "</Relationships>",
        "utf8",
      ),
    },
    {
      name: "word/document.xml",
      data: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
          `<w:body><w:p><w:r><w:t>${xmlEscaped}</w:t></w:r></w:p></w:body></w:document>`,
        "utf8",
      ),
    },
  ];

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const checksum = crc32(entry.data) >>> 0;
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(entry.data.length, 18);
    localHeader.writeUInt32LE(entry.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);

    localParts.push(localHeader, nameBuf, entry.data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(entry.data.length, 20);
    centralHeader.writeUInt32LE(entry.data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + entry.data.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function extractCookie(headers: string[] | undefined, name: string): string | null {
  if (!headers) return null;
  const hit = headers.find((c) => c.startsWith(`${name}=`));
  if (!hit) return null;
  const raw = hit.slice(name.length + 1).split(";")[0];
  return raw ? decodeURIComponent(raw) : null;
}

describe("Phase 2: projects, private storage, validation, and immutable versions", () => {
  const runTag = randomUUID().slice(0, 8);
  const testPassword = `DocTest!-${randomUUID()}`;
  let tempStorageDir = "";
  let alphaOrgId = "";
  let betaOrgId = "";
  let alphaProjectId = "";
  let betaProjectId = "";
  let betaReviewerId = "";
  let app: ReturnType<typeof createApp>;

  const emails = {
    alphaDesigner: `p2-ad-${runTag}@alpha.test`,
    alphaReviewer: `p2-ar-${runTag}@alpha.test`,
    alphaMarketing: `p2-am-${runTag}@alpha.test`,
    betaReviewer: `p2-br-${runTag}@beta.test`,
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
    tempStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), `futeone-test-${runTag}-`));
    process.env.NODE_ENV = "test";
    process.env.DATABASE_URL = getSafeTestDatabaseUrl();
    process.env.STORAGE_DIR = tempStorageDir;
    process.env.COOKIE_SECURE = "false";
    process.env.ALLOWED_ORIGINS = "http://localhost:3000";
    resetEnvCacheForTest();

    await applyMigrationsToTestDb();

    const pool = getDatabasePool();
    const aOrg = await pool.query<{ id: string }>(
      `INSERT INTO organisations (name, slug) VALUES ($1, $2) RETURNING id`,
      ["Alpha Test P2", `p2-alpha-${runTag}`],
    );
    const bOrg = await pool.query<{ id: string }>(
      `INSERT INTO organisations (name, slug) VALUES ($1, $2) RETURNING id`,
      ["Beta Test P2", `p2-beta-${runTag}`],
    );
    alphaOrgId = aOrg.rows[0]!.id;
    betaOrgId = bOrg.rows[0]!.id;

    const aProj = await pool.query<{ id: string }>(
      `INSERT INTO projects (organisation_id, name, slug) VALUES ($1, $2, $3) RETURNING id`,
      [alphaOrgId, "Cedar Heights", "cedar-heights"],
    );
    const bProj = await pool.query<{ id: string }>(
      `INSERT INTO projects (organisation_id, name, slug) VALUES ($1, $2, $3) RETURNING id`,
      [betaOrgId, "Maple Court", "maple-court"],
    );
    alphaProjectId = aProj.rows[0]!.id;
    betaProjectId = bProj.rows[0]!.id;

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
    for (const u of userDefs) {
      const inserted = await pool.query<{ id: string }>(
        `INSERT INTO users (organisation_id, email, display_name, password_hash, role)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [u.org, u.email, u.name, passwordHash, u.role],
      );
      if (u.key === "br") betaReviewerId = inserted.rows[0]!.id;
    }

    app = createApp();
  });

  afterAll(async () => {
    const pool = getDatabasePool();
    const orgIds = [alphaOrgId, betaOrgId].filter(Boolean);
    if (orgIds.length > 0) {
      await pool.query("DELETE FROM document_versions WHERE organisation_id = ANY($1::uuid[])", [
        orgIds,
      ]);
      await pool.query("DELETE FROM projects WHERE organisation_id = ANY($1::uuid[])", [orgIds]);
      await pool.query("DELETE FROM sessions WHERE organisation_id = ANY($1::uuid[])", [orgIds]);
      await pool.query("DELETE FROM users WHERE organisation_id = ANY($1::uuid[])", [orgIds]);
      await pool.query("DELETE FROM organisations WHERE id = ANY($1::uuid[])", [orgIds]);
    }
    if (tempStorageDir) {
      await fs.rm(tempStorageDir, { recursive: true, force: true });
    }
    await closeDatabasePool();
  });

  it("scopes project listing and direct-ID access strictly by organisation", async () => {
    const alpha = await loginAs(emails.alphaDesigner);
    const beta = await loginAs(emails.betaReviewer);

    const alphaList = await request(app).get("/api/v1/projects").set("Cookie", alpha.sessionCookie);
    expect(alphaList.status).toBe(200);
    expect(alphaList.body.data.map((p: { id: string }) => p.id)).toEqual([alphaProjectId]);

    const betaCrossRead = await request(app)
      .get(`/api/v1/projects/${alphaProjectId}`)
      .set("Cookie", beta.sessionCookie);
    expect(betaCrossRead.status).toBe(404);

    const betaCrossVersions = await request(app)
      .get(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", beta.sessionCookie);
    expect(betaCrossVersions.status).toBe(404);

    expect(betaProjectId).toBeTruthy();
  });

  it("blocks non-designers from uploading and requires CSRF token", async () => {
    const designer = await loginAs(emails.alphaDesigner);
    const reviewer = await loginAs(emails.alphaReviewer);
    const marketing = await loginAs(emails.alphaMarketing);

    const v1Path = path.resolve(__dirname, "../../../sample-briefs/alpha-cedar-heights-v1.txt");

    const noCsrf = await request(app)
      .post(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", designer.sessionCookie)
      .attach("file", v1Path);
    expect(noCsrf.status).toBe(403);

    const reviewerUpload = await request(app)
      .post(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", reviewer.sessionCookie)
      .set("x-csrf-token", reviewer.csrfToken)
      .attach("file", v1Path);
    expect(reviewerUpload.status).toBe(403);

    const marketingUpload = await request(app)
      .post(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", marketing.sessionCookie)
      .set("x-csrf-token", marketing.csrfToken)
      .attach("file", v1Path);
    expect(marketingUpload.status).toBe(403);
  });

  it("preserves V1 immutably after V2 upload and accepts valid text-based PDFs", async () => {
    const designer = await loginAs(emails.alphaDesigner);
    const v1Path = path.resolve(__dirname, "../../../sample-briefs/alpha-cedar-heights-v1.txt");
    const v2Path = path.resolve(__dirname, "../../../sample-briefs/alpha-cedar-heights-v2.txt");

    const v1Res = await request(app)
      .post(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .attach("file", v1Path);
    expect(v1Res.status).toBe(201);
    expect(v1Res.body.data.versionNumber).toBe(1);
    const v1Id = v1Res.body.data.id as string;

    const v2Res = await request(app)
      .post(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .attach("file", v2Path);
    expect(v2Res.status).toBe(201);
    expect(v2Res.body.data.versionNumber).toBe(2);

    // Verify V1 remained completely intact.
    const v1Check = await request(app)
      .get(`/api/v1/projects/${alphaProjectId}/versions/${v1Id}`)
      .set("Cookie", designer.sessionCookie);
    expect(v1Check.status).toBe(200);
    expect(v1Check.body.data.extractedText).toContain("limestone");
    expect(v1Check.body.data.extractedText).toContain("1,200 sqm");
    expect(v1Check.body.data.extractedText).not.toContain("terracotta");

    // Verify text-based PDF upload and extraction.
    const pdfBuffer = buildMinimalTextPdf("Cedar Heights PDF addendum: facade terracotta.");
    const v3PdfRes = await request(app)
      .post(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .attach("file", pdfBuffer, { filename: "addendum.pdf", contentType: "application/pdf" });
    expect(v3PdfRes.status).toBe(201);
    expect(v3PdfRes.body.data.versionNumber).toBe(3);
    expect(v3PdfRes.body.data.mimeType).toBe("application/pdf");
    expect(v3PdfRes.body.data.extractedText).toContain("Cedar Heights PDF addendum");

    // Database composite FK blocks pairing Alpha project with Beta uploader.
    await expect(
      getDatabasePool().query(
        `INSERT INTO document_versions
           (organisation_id, project_id, version_number, file_name, mime_type, size_bytes, sha256, storage_key, extracted_text, uploaded_by_id)
         VALUES ($1, $2, 99, 'bad.txt', 'text/plain', 10, $3, $4, 'hello', $5)`,
        [alphaOrgId, alphaProjectId, "a".repeat(64), `bad/${randomUUID()}.txt`, betaReviewerId],
      ),
    ).rejects.toThrow();
  });

  it("rejects empty, unsupported, binary TXT, and fake PDF uploads", async () => {
    const designer = await loginAs(emails.alphaDesigner);

    const unsupported = await request(app)
      .post(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .attach("file", Buffer.from("nope"), {
        filename: "malware.exe",
        contentType: "application/octet-stream",
      });
    expect(unsupported.status).toBe(400);

    const empty = await request(app)
      .post(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .attach("file", Buffer.alloc(0), { filename: "empty.txt", contentType: "text/plain" });
    expect(empty.status).toBe(400);

    const binaryTxt = await request(app)
      .post(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .attach("file", Buffer.from([0x00, 0x01, 0x02, 0x03]), {
        filename: "binary.txt",
        contentType: "text/plain",
      });
    expect(binaryTxt.status).toBe(400);

    const fakePdf = await request(app)
      .post(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .attach("file", Buffer.from("not actually a pdf"), {
        filename: "fake.pdf",
        contentType: "application/pdf",
      });
    expect(fakePdf.status).toBe(400);
  });

  it("downloads original files securely for same-org users and blocks cross-tenant access", async () => {
    const designer = await loginAs(emails.alphaDesigner);
    const beta = await loginAs(emails.betaReviewer);

    const listRes = await request(app)
      .get(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", designer.sessionCookie);
    expect(listRes.status).toBe(200);
    const v1 = (listRes.body.data as Array<{ id: string; versionNumber: number }>).find(
      (v) => v.versionNumber === 1,
    );
    expect(v1).toBeTruthy();

    const downloadRes = await request(app)
      .get(`/api/v1/projects/${alphaProjectId}/versions/${v1!.id}/download`)
      .set("Cookie", designer.sessionCookie);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers["x-content-type-options"]).toBe("nosniff");
    expect(downloadRes.headers["content-disposition"]).toContain("attachment;");
    expect(downloadRes.headers["content-disposition"]).toContain("alpha-cedar-heights-v1.txt");
    expect(downloadRes.text).toContain("Entrance facade: limestone.");

    const crossDownload = await request(app)
      .get(`/api/v1/projects/${alphaProjectId}/versions/${v1!.id}/download`)
      .set("Cookie", beta.sessionCookie);
    expect(crossDownload.status).toBe(404);

    const missingDownload = await request(app)
      .get(`/api/v1/projects/${alphaProjectId}/versions/${randomUUID()}/download`)
      .set("Cookie", designer.sessionCookie);
    expect(missingDownload.status).toBe(404);
  });

  it("parses valid .docx uploads and rejects corrupted .docx files", async () => {
    const designer = await loginAs(emails.alphaDesigner);
    const docxBuffer = buildMinimalDocx("Orchard Terrace DOCX addendum: solar array 150 kW.");

    const uploadRes = await request(app)
      .post(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .attach("file", docxBuffer, {
        filename: "orchard-addendum.docx",
        contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.data.extractedText).toContain("solar array 150 kW");
    expect(uploadRes.body.data.mimeType).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );

    const downloadRes = await request(app)
      .get(`/api/v1/projects/${alphaProjectId}/versions/${uploadRes.body.data.id}/download`)
      .set("Cookie", designer.sessionCookie);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers["x-content-type-options"]).toBe("nosniff");
    expect(downloadRes.headers["content-disposition"]).toContain("orchard-addendum.docx");

    const fakeDocx = await request(app)
      .post(`/api/v1/projects/${alphaProjectId}/versions`)
      .set("Cookie", designer.sessionCookie)
      .set("x-csrf-token", designer.csrfToken)
      .attach("file", Buffer.from("not a zip archive"), {
        filename: "broken.docx",
        contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
    expect(fakeDocx.status).toBe(400);
  });
});
