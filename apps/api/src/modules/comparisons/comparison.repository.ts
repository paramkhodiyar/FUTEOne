import type {
  ChangeKind,
  ComparisonDetail,
  ComparisonStatus,
  ComparisonSummary,
  Department,
  DetectedChangeRecord,
  DiffLine,
  ImpactType,
  ReviewStatus,
} from "@futeone/contracts";
import { getDatabasePool } from "../../infrastructure/database/pool.js";
import { createPendingReviewNotifications } from "../notifications/notification.repository.js";
import type { ValidatedDetectedChange } from "./evidence-validator.js";

interface ComparisonSummaryRow {
  id: string;
  project_id: string;
  old_version_id: string;
  new_version_id: string;
  old_version_number: number;
  new_version_number: number;
  status: ComparisonStatus;
  summary: string | null;
  ai_model: string | null;
  error_code: string | null;
  error_message: string | null;
  attempt_count: number;
  change_count: string;
  created_by_id: string;
  created_by_name: string;
  created_at: Date;
  updated_at: Date;
  completed_at: Date | null;
}

interface ComparisonDetailRow extends ComparisonSummaryRow {
  diff_lines: DiffLine[] | null;
  old_file_name: string;
  old_extracted_text: string;
  new_file_name: string;
  new_extracted_text: string;
}

interface DetectedChangeRow {
  id: string;
  comparison_id: string;
  project_id: string;
  field: string;
  change_kind: ChangeKind;
  old_value: string | null;
  new_value: string | null;
  evidence_old: string;
  evidence_new: string;
  evidence_verified: boolean;
  affected_departments: Department[];
  suggested_action: string;
  impact_type: ImpactType;
  review_status: ReviewStatus;
  created_at: Date;
}

function mapSummary(row: ComparisonSummaryRow): ComparisonSummary {
  return {
    id: row.id,
    projectId: row.project_id,
    oldVersionId: row.old_version_id,
    newVersionId: row.new_version_id,
    oldVersionNumber: row.old_version_number,
    newVersionNumber: row.new_version_number,
    status: row.status,
    summary: row.summary,
    aiModel: row.ai_model,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    attemptCount: row.attempt_count,
    changeCount: Number(row.change_count ?? 0),
    createdById: row.created_by_id,
    createdByName: row.created_by_name,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    completedAt: row.completed_at ? row.completed_at.toISOString() : null,
  };
}

function mapChange(row: DetectedChangeRow): DetectedChangeRecord {
  return {
    id: row.id,
    comparisonId: row.comparison_id,
    projectId: row.project_id,
    field: row.field,
    changeKind: row.change_kind,
    oldValue: row.old_value,
    newValue: row.new_value,
    evidence: {
      old: row.evidence_old,
      new: row.evidence_new,
    },
    evidenceVerified: row.evidence_verified,
    affectedDepartments: row.affected_departments,
    suggestedAction: row.suggested_action,
    impactType: row.impact_type,
    reviewStatus: row.review_status,
    createdAt: row.created_at.toISOString(),
  };
}

export async function listComparisonsByProject(
  organisationId: string,
  projectId: string,
  approvedOnly: boolean,
): Promise<ComparisonSummary[]> {
  const result = await getDatabasePool().query<ComparisonSummaryRow>(
    `SELECT
       c.id,
       c.project_id,
       c.old_version_id,
       c.new_version_id,
       ov.version_number AS old_version_number,
       nv.version_number AS new_version_number,
       c.status,
       c.summary,
       c.ai_model,
       c.error_code,
       c.error_message,
       c.attempt_count,
       COUNT(dc.id) FILTER (
         WHERE ($3::boolean = FALSE OR dc.review_status = 'APPROVED')
       )::text AS change_count,
       c.created_by_id,
       u.display_name AS created_by_name,
       c.created_at,
       c.updated_at,
       c.completed_at
     FROM comparisons c
     INNER JOIN document_versions ov
       ON ov.id = c.old_version_id AND ov.organisation_id = c.organisation_id
     INNER JOIN document_versions nv
       ON nv.id = c.new_version_id AND nv.organisation_id = c.organisation_id
     INNER JOIN users u
       ON u.id = c.created_by_id AND u.organisation_id = c.organisation_id
     LEFT JOIN detected_changes dc
       ON dc.comparison_id = c.id AND dc.organisation_id = c.organisation_id
     WHERE c.organisation_id = $1 AND c.project_id = $2
     GROUP BY c.id, ov.version_number, nv.version_number, u.display_name
     ORDER BY c.created_at DESC`,
    [organisationId, projectId, approvedOnly],
  );
  return result.rows.map(mapSummary);
}

export async function findComparisonByVersionPair(
  organisationId: string,
  projectId: string,
  oldVersionId: string,
  newVersionId: string,
): Promise<{ id: string; status: ComparisonStatus } | null> {
  const result = await getDatabasePool().query<{ id: string; status: ComparisonStatus }>(
    `SELECT id, status
     FROM comparisons
     WHERE organisation_id = $1
       AND project_id = $2
       AND old_version_id = $3
       AND new_version_id = $4
     LIMIT 1`,
    [organisationId, projectId, oldVersionId, newVersionId],
  );
  return result.rows[0] ?? null;
}

export async function findComparisonDetail(
  organisationId: string,
  comparisonId: string,
  approvedOnly: boolean,
): Promise<ComparisonDetail | null> {
  const pool = getDatabasePool();
  const compResult = await pool.query<ComparisonDetailRow>(
    `SELECT
       c.id,
       c.project_id,
       c.old_version_id,
       c.new_version_id,
       ov.version_number AS old_version_number,
       ov.file_name AS old_file_name,
       ov.extracted_text AS old_extracted_text,
       nv.version_number AS new_version_number,
       nv.file_name AS new_file_name,
       nv.extracted_text AS new_extracted_text,
       c.status,
       c.summary,
       c.diff_lines,
       c.ai_model,
       c.error_code,
       c.error_message,
       c.attempt_count,
       '0' AS change_count,
       c.created_by_id,
       u.display_name AS created_by_name,
       c.created_at,
       c.updated_at,
       c.completed_at
     FROM comparisons c
     INNER JOIN document_versions ov
       ON ov.id = c.old_version_id AND ov.organisation_id = c.organisation_id
     INNER JOIN document_versions nv
       ON nv.id = c.new_version_id AND nv.organisation_id = c.organisation_id
     INNER JOIN users u
       ON u.id = c.created_by_id AND u.organisation_id = c.organisation_id
     WHERE c.organisation_id = $1 AND c.id = $2
     LIMIT 1`,
    [organisationId, comparisonId],
  );
  const comp = compResult.rows[0];
  if (!comp) {
    return null;
  }

  const changesResult = await pool.query<DetectedChangeRow>(
    `SELECT
       id,
       comparison_id,
       project_id,
       field,
       change_kind,
       old_value,
       new_value,
       evidence_old,
       evidence_new,
       evidence_verified,
       affected_departments,
       suggested_action,
       impact_type,
       review_status,
       created_at
     FROM detected_changes
     WHERE organisation_id = $1
       AND comparison_id = $2
       AND ($3::boolean = FALSE OR review_status = 'APPROVED')
     ORDER BY created_at ASC, field ASC`,
    [organisationId, comparisonId, approvedOnly],
  );

  const changes = changesResult.rows.map(mapChange);
  return {
    ...mapSummary({ ...comp, change_count: String(changes.length) }),
    diffLines: comp.diff_lines ?? [],
    changes,
    oldVersion: {
      id: comp.old_version_id,
      versionNumber: comp.old_version_number,
      fileName: comp.old_file_name,
      extractedText: comp.old_extracted_text,
    },
    newVersion: {
      id: comp.new_version_id,
      versionNumber: comp.new_version_number,
      fileName: comp.new_file_name,
      extractedText: comp.new_extracted_text,
    },
  };
}

export async function createOrReuseComparisonRecord(params: {
  organisationId: string;
  projectId: string;
  oldVersionId: string;
  newVersionId: string;
  diffLines: DiffLine[];
  createdById: string;
}): Promise<{ id: string; status: ComparisonStatus; created: boolean }> {
  const result = await getDatabasePool().query<{ id: string; status: ComparisonStatus }>(
    `INSERT INTO comparisons (
       organisation_id,
       project_id,
       old_version_id,
       new_version_id,
       status,
       diff_lines,
       created_by_id
     )
     VALUES ($1, $2, $3, $4, 'PENDING', $5::jsonb, $6)
     ON CONFLICT (project_id, old_version_id, new_version_id) DO NOTHING
     RETURNING id, status`,
    [
      params.organisationId,
      params.projectId,
      params.oldVersionId,
      params.newVersionId,
      JSON.stringify(params.diffLines),
      params.createdById,
    ],
  );

  if (result.rows[0]) {
    return { ...result.rows[0], created: true };
  }

  const existing = await findComparisonByVersionPair(
    params.organisationId,
    params.projectId,
    params.oldVersionId,
    params.newVersionId,
  );
  if (!existing) {
    throw new Error("Comparison already exists but could not be reloaded within tenant scope.");
  }
  return { ...existing, created: false };
}

export async function markComparisonProcessing(
  organisationId: string,
  comparisonId: string,
): Promise<boolean> {
  const result = await getDatabasePool().query(
    `UPDATE comparisons
     SET status = 'PROCESSING',
         attempt_count = attempt_count + 1,
         error_code = NULL,
         error_message = NULL,
         updated_at = NOW()
     WHERE organisation_id = $1
       AND id = $2
       AND status IN ('PENDING', 'FAILED')`,
    [organisationId, comparisonId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function saveComparisonCompleted(params: {
  organisationId: string;
  projectId: string;
  comparisonId: string;
  summary: string;
  aiModel: string | null;
  changes: ValidatedDetectedChange[];
}): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");

    await client.query(
      `DELETE FROM detected_changes
       WHERE organisation_id = $1 AND comparison_id = $2`,
      [params.organisationId, params.comparisonId],
    );

    const insertedChanges: Array<{
      id: string;
      field: string;
      oldValue: string | null;
      newValue: string | null;
    }> = [];

    for (const change of params.changes) {
      const inserted = await client.query<{
        id: string;
        field: string;
        old_value: string | null;
        new_value: string | null;
      }>(
        `INSERT INTO detected_changes (
           organisation_id,
           project_id,
           comparison_id,
           field,
           change_kind,
           old_value,
           new_value,
           evidence_old,
           evidence_new,
           evidence_verified,
           affected_departments,
           suggested_action,
           impact_type,
           review_status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::text[], $12, $13, 'PENDING')
         RETURNING id, field, old_value, new_value`,
        [
          params.organisationId,
          params.projectId,
          params.comparisonId,
          change.field,
          change.changeKind,
          change.oldValue,
          change.newValue,
          change.evidence.old,
          change.evidence.new,
          change.evidenceVerified,
          change.affectedDepartments,
          change.suggestedAction,
          change.impactType,
        ],
      );
      const row = inserted.rows[0];
      if (row) {
        insertedChanges.push({
          id: row.id,
          field: row.field,
          oldValue: row.old_value,
          newValue: row.new_value,
        });
      }
    }

    if (insertedChanges.length > 0) {
      const projectResult = await client.query<{ name: string }>(
        `SELECT name FROM projects WHERE organisation_id = $1 AND id = $2 LIMIT 1`,
        [params.organisationId, params.projectId],
      );
      await createPendingReviewNotifications(client, {
        organisationId: params.organisationId,
        projectName: projectResult.rows[0]?.name ?? "Project",
        changes: insertedChanges,
      });
    }

    await client.query(
      `UPDATE comparisons
       SET status = 'COMPLETED',
           summary = $3,
           ai_model = $4,
           error_code = NULL,
           error_message = NULL,
           completed_at = NOW(),
           updated_at = NOW()
       WHERE organisation_id = $1 AND id = $2`,
      [params.organisationId, params.comparisonId, params.summary, params.aiModel],
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function saveComparisonFailed(params: {
  organisationId: string;
  comparisonId: string;
  errorCode: string;
  errorMessage: string;
}): Promise<void> {
  await getDatabasePool().query(
    `UPDATE comparisons
     SET status = 'FAILED',
         error_code = $3,
         error_message = $4,
         updated_at = NOW()
     WHERE organisation_id = $1 AND id = $2`,
    [params.organisationId, params.comparisonId, params.errorCode, params.errorMessage],
  );
}
