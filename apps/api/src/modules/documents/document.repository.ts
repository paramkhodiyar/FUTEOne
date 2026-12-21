import type { DocumentVersionDetail, DocumentVersionSummary } from "@futeone/contracts";
import { getDatabasePool } from "../../infrastructure/database/pool.js";
import type { AllowedMimeType } from "./document-parser.js";

interface VersionSummaryRow {
  id: string;
  project_id: string;
  version_number: number;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  text_length: number;
  uploaded_by_id: string;
  uploaded_by_name: string;
  uploaded_by_email: string;
  created_at: Date;
}

interface VersionDetailRow extends VersionSummaryRow {
  extracted_text: string;
}

function mapSummary(row: VersionSummaryRow): DocumentVersionSummary {
  return {
    id: row.id,
    projectId: row.project_id,
    versionNumber: row.version_number,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    sha256: row.sha256,
    textLength: row.text_length,
    uploadedBy: {
      id: row.uploaded_by_id,
      displayName: row.uploaded_by_name,
      email: row.uploaded_by_email,
    },
    createdAt: row.created_at.toISOString(),
  };
}

function mapDetail(row: VersionDetailRow): DocumentVersionDetail {
  return {
    ...mapSummary(row),
    extractedText: row.extracted_text,
  };
}

export async function listVersionsByProject(
  organisationId: string,
  projectId: string,
): Promise<DocumentVersionSummary[]> {
  const result = await getDatabasePool().query<VersionSummaryRow>(
    `SELECT
       dv.id,
       dv.project_id,
       dv.version_number,
       dv.file_name,
       dv.mime_type,
       dv.size_bytes,
       dv.sha256,
       char_length(dv.extracted_text)::int AS text_length,
       u.id AS uploaded_by_id,
       u.display_name AS uploaded_by_name,
       u.email AS uploaded_by_email,
       dv.created_at
     FROM document_versions dv
     INNER JOIN users u
       ON u.id = dv.uploaded_by_id
      AND u.organisation_id = dv.organisation_id
     WHERE dv.organisation_id = $1 AND dv.project_id = $2
     ORDER BY dv.version_number DESC`,
    [organisationId, projectId],
  );
  return result.rows.map(mapSummary);
}

export async function findVersionById(
  organisationId: string,
  projectId: string,
  versionId: string,
): Promise<DocumentVersionDetail | null> {
  const result = await getDatabasePool().query<VersionDetailRow>(
    `SELECT
       dv.id,
       dv.project_id,
       dv.version_number,
       dv.file_name,
       dv.mime_type,
       dv.size_bytes,
       dv.sha256,
       char_length(dv.extracted_text)::int AS text_length,
       dv.extracted_text,
       u.id AS uploaded_by_id,
       u.display_name AS uploaded_by_name,
       u.email AS uploaded_by_email,
       dv.created_at
     FROM document_versions dv
     INNER JOIN users u
       ON u.id = dv.uploaded_by_id
      AND u.organisation_id = dv.organisation_id
     WHERE dv.organisation_id = $1
       AND dv.project_id = $2
       AND dv.id = $3
     LIMIT 1`,
    [organisationId, projectId, versionId],
  );
  const row = result.rows[0];
  return row ? mapDetail(row) : null;
}

export interface VersionDownloadRecord {
  id: string;
  versionNumber: number;
  fileName: string;
  mimeType: AllowedMimeType;
  sizeBytes: number;
  storageKey: string;
}

export async function findVersionForDownload(
  organisationId: string,
  projectId: string,
  versionId: string,
): Promise<VersionDownloadRecord | null> {
  const result = await getDatabasePool().query<{
    id: string;
    version_number: number;
    file_name: string;
    mime_type: AllowedMimeType;
    size_bytes: number;
    storage_key: string;
  }>(
    `SELECT id, version_number, file_name, mime_type, size_bytes, storage_key
     FROM document_versions
     WHERE organisation_id = $1
       AND project_id = $2
       AND id = $3
     LIMIT 1`,
    [organisationId, projectId, versionId],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    versionNumber: row.version_number,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    storageKey: row.storage_key,
  };
}

/**
 * Inserts a new immutable document version inside a transaction.
 * Locks the parent project row so concurrent uploads receive sequential version numbers.
 */
export async function insertNextDocumentVersion(params: {
  organisationId: string;
  projectId: string;
  uploadedById: string;
  fileName: string;
  mimeType: AllowedMimeType;
  sizeBytes: number;
  sha256: string;
  storageKey: string;
  extractedText: string;
}): Promise<DocumentVersionDetail | null> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");

    const projectLock = await client.query<{ id: string }>(
      `SELECT id FROM projects WHERE organisation_id = $1 AND id = $2 FOR UPDATE`,
      [params.organisationId, params.projectId],
    );
    if (projectLock.rowCount === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    const nextResult = await client.query<{ next_version: number }>(
      `SELECT (COALESCE(MAX(version_number), 0) + 1)::int AS next_version
       FROM document_versions
       WHERE organisation_id = $1 AND project_id = $2`,
      [params.organisationId, params.projectId],
    );
    const nextVersion = nextResult.rows[0]!.next_version;

    const inserted = await client.query<VersionDetailRow>(
      `INSERT INTO document_versions (
         organisation_id,
         project_id,
         version_number,
         file_name,
         mime_type,
         size_bytes,
         sha256,
         storage_key,
         extracted_text,
         uploaded_by_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING
         id,
         project_id,
         version_number,
         file_name,
         mime_type,
         size_bytes,
         sha256,
         char_length(extracted_text)::int AS text_length,
         extracted_text,
         uploaded_by_id,
         (SELECT display_name FROM users WHERE id = $10 AND organisation_id = $1) AS uploaded_by_name,
         (SELECT email FROM users WHERE id = $10 AND organisation_id = $1) AS uploaded_by_email,
         created_at`,
      [
        params.organisationId,
        params.projectId,
        nextVersion,
        params.fileName,
        params.mimeType,
        params.sizeBytes,
        params.sha256,
        params.storageKey,
        params.extractedText,
        params.uploadedById,
      ],
    );

    await client.query(
      `UPDATE projects SET updated_at = NOW() WHERE organisation_id = $1 AND id = $2`,
      [params.organisationId, params.projectId],
    );

    await client.query("COMMIT");
    return mapDetail(inserted.rows[0]!);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
