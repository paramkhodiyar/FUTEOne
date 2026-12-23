import type {
  ChangeDetail,
  ChangeKind,
  ChangeListItem,
  ChangeQueue,
  ChangeSort,
  Department,
  ImpactType,
  ReviewDecisionRecord,
  ReviewDecisionType,
  ReviewStatus,
} from "@futeone/contracts";
import { getDatabasePool } from "../../infrastructure/database/pool.js";
import { recordAuditEvent } from "../audit/audit.repository.js";
import {
  createApprovalNotifications,
  createReapprovalNotifications,
  createRejectionNotifications,
} from "../notifications/notification.repository.js";

interface ChangeRow {
  id: string;
  comparison_id: string;
  project_id: string;
  project_name: string;
  old_version_number: number;
  new_version_number: number;
  old_file_name?: string;
  new_file_name?: string;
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
  priority: number;
  designer_note: string | null;
  resolved_by_version_id: string | null;
  resolved_by_version_number: number | null;
  resolved_at: Date | null;
  closed_at: Date | null;
  created_at: Date;
  updated_at: Date;
  decision_id: string | null;
  decision_reviewer_id: string | null;
  decision_reviewer_name: string | null;
  decision_reviewer_email: string | null;
  decision_type: ReviewDecisionType | null;
  decision_comment: string | null;
  decision_created_at: Date | null;
}

interface DecisionRow {
  id: string;
  change_id: string;
  reviewer_id: string;
  reviewer_name: string;
  reviewer_email: string;
  decision: ReviewDecisionType;
  comment: string | null;
  created_at: Date;
}

function mapDecisionRow(row: DecisionRow): ReviewDecisionRecord {
  return {
    id: row.id,
    changeId: row.change_id,
    reviewerId: row.reviewer_id,
    reviewerName: row.reviewer_name,
    reviewerEmail: row.reviewer_email,
    decision: row.decision,
    comment: row.comment,
    createdAt: row.created_at.toISOString(),
  };
}

function mapChangeRow(row: ChangeRow): ChangeListItem {
  const latestDecision: ReviewDecisionRecord | null =
    row.decision_id &&
    row.decision_reviewer_id &&
    row.decision_reviewer_name &&
    row.decision_reviewer_email &&
    row.decision_type &&
    row.decision_created_at
      ? {
          id: row.decision_id,
          changeId: row.id,
          reviewerId: row.decision_reviewer_id,
          reviewerName: row.decision_reviewer_name,
          reviewerEmail: row.decision_reviewer_email,
          decision: row.decision_type,
          comment: row.decision_comment,
          createdAt: row.decision_created_at.toISOString(),
        }
      : null;

  return {
    id: row.id,
    comparisonId: row.comparison_id,
    projectId: row.project_id,
    projectName: row.project_name,
    oldVersionNumber: row.old_version_number,
    newVersionNumber: row.new_version_number,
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
    priority: Number(row.priority ?? 3),
    designerNote: row.designer_note,
    resolvedByVersionId: row.resolved_by_version_id,
    resolvedByVersionNumber: row.resolved_by_version_number,
    resolvedAt: row.resolved_at ? row.resolved_at.toISOString() : null,
    closedAt: row.closed_at ? row.closed_at.toISOString() : null,
    latestDecision,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

const CHANGE_ORDER_BY: Record<ChangeSort, string> = {
  priority: "dc.priority ASC, COALESCE(dc.resolved_at, dc.created_at) ASC, dc.id ASC",
  newest: "dc.created_at DESC, dc.id DESC",
  oldest: "dc.created_at ASC, dc.id ASC",
  updated: "dc.updated_at DESC, dc.created_at DESC",
  title_asc: "lower(dc.field) ASC, dc.created_at DESC",
  title_desc: "lower(dc.field) DESC, dc.created_at DESC",
  project_asc: "lower(p.name) ASC, lower(dc.field) ASC",
};

export async function listChangesByTenant(params: {
  organisationId: string;
  status?: ReviewStatus;
  queue?: ChangeQueue;
  projectId?: string;
  department?: Department;
  q?: string;
  archived?: boolean;
  sort?: ChangeSort;
  limit: number;
  offset: number;
}): Promise<ChangeListItem[]> {
  const search = params.q?.trim() ? `%${params.q.trim()}%` : null;
  const orderBy = CHANGE_ORDER_BY[params.sort ?? "newest"] ?? CHANGE_ORDER_BY.newest;
  const result = await getDatabasePool().query<ChangeRow>(
    `SELECT
       dc.id,
       dc.comparison_id,
       dc.project_id,
       p.name AS project_name,
       ov.version_number AS old_version_number,
       nv.version_number AS new_version_number,
       dc.field,
       dc.change_kind,
       dc.old_value,
       dc.new_value,
       dc.evidence_old,
       dc.evidence_new,
       dc.evidence_verified,
       dc.affected_departments,
       dc.suggested_action,
       dc.impact_type,
       dc.review_status,
       dc.priority,
       dc.designer_note,
       dc.resolved_by_version_id,
       rv.version_number AS resolved_by_version_number,
       dc.resolved_at,
       dc.closed_at,
       dc.created_at,
       dc.updated_at,
       ld.id AS decision_id,
       ld.reviewer_id AS decision_reviewer_id,
       ld.reviewer_name AS decision_reviewer_name,
       ld.reviewer_email AS decision_reviewer_email,
       ld.decision AS decision_type,
       ld.comment AS decision_comment,
       ld.created_at AS decision_created_at
     FROM detected_changes dc
     INNER JOIN projects p
       ON p.id = dc.project_id AND p.organisation_id = dc.organisation_id
     INNER JOIN comparisons c
       ON c.id = dc.comparison_id AND c.organisation_id = dc.organisation_id
     INNER JOIN document_versions ov
       ON ov.id = c.old_version_id AND ov.organisation_id = c.organisation_id
     INNER JOIN document_versions nv
       ON nv.id = c.new_version_id AND nv.organisation_id = c.organisation_id
     LEFT JOIN document_versions rv
       ON rv.id = dc.resolved_by_version_id AND rv.organisation_id = dc.organisation_id
     LEFT JOIN LATERAL (
       SELECT
         rd.id,
         rd.reviewer_id,
         u.display_name AS reviewer_name,
         u.email AS reviewer_email,
         rd.decision,
         rd.comment,
         rd.created_at
       FROM review_decisions rd
       INNER JOIN users u
         ON u.id = rd.reviewer_id AND u.organisation_id = rd.organisation_id
       WHERE rd.organisation_id = dc.organisation_id AND rd.change_id = dc.id
       ORDER BY rd.created_at DESC
       LIMIT 1
     ) ld ON TRUE
     WHERE dc.organisation_id = $1
       AND ($2::text IS NULL OR dc.review_status = $2)
       AND ($3::uuid IS NULL OR dc.project_id = $3)
       AND ($4::text IS NULL OR $4 = ANY(dc.affected_departments))
       AND ($5::text IS NULL OR dc.field ILIKE $5 OR p.name ILIKE $5 OR COALESCE(dc.old_value, '') ILIKE $5 OR COALESCE(dc.new_value, '') ILIKE $5 OR dc.suggested_action ILIKE $5)
       AND ($8::boolean IS NULL OR ($8 = TRUE AND dc.closed_at IS NOT NULL) OR ($8 = FALSE AND dc.closed_at IS NULL))
       AND ($9::text IS NULL OR ($9 = 'new' AND dc.review_status = 'PENDING') OR ($9 = 'reapproval' AND dc.review_status = 'REJECTED' AND dc.closed_at IS NULL AND dc.resolved_by_version_id IS NOT NULL))
     ORDER BY ${orderBy}
     LIMIT $6 OFFSET $7`,
    [
      params.organisationId,
      params.status ?? null,
      params.projectId ?? null,
      params.department ?? null,
      search,
      params.limit,
      params.offset,
      params.archived ?? null,
      params.queue ?? null,
    ],
  );

  return result.rows.map(mapChangeRow);
}

export async function countChangesByTenant(params: {
  organisationId: string;
  status?: ReviewStatus;
  queue?: ChangeQueue;
  projectId?: string;
  department?: Department;
  q?: string;
  archived?: boolean;
}): Promise<number> {
  const search = params.q?.trim() ? `%${params.q.trim()}%` : null;
  const result = await getDatabasePool().query<{ total: string }>(
    `SELECT COUNT(*)::text AS total
     FROM detected_changes dc
     INNER JOIN projects p
       ON p.id = dc.project_id AND p.organisation_id = dc.organisation_id
     WHERE dc.organisation_id = $1
       AND ($2::text IS NULL OR dc.review_status = $2)
       AND ($3::uuid IS NULL OR dc.project_id = $3)
       AND ($4::text IS NULL OR $4 = ANY(dc.affected_departments))
       AND ($5::text IS NULL OR dc.field ILIKE $5 OR p.name ILIKE $5 OR COALESCE(dc.old_value, '') ILIKE $5 OR COALESCE(dc.new_value, '') ILIKE $5 OR dc.suggested_action ILIKE $5)
       AND ($6::boolean IS NULL OR ($6 = TRUE AND dc.closed_at IS NOT NULL) OR ($6 = FALSE AND dc.closed_at IS NULL))
       AND ($7::text IS NULL OR ($7 = 'new' AND dc.review_status = 'PENDING') OR ($7 = 'reapproval' AND dc.review_status = 'REJECTED' AND dc.closed_at IS NULL AND dc.resolved_by_version_id IS NOT NULL))`,
    [
      params.organisationId,
      params.status ?? null,
      params.projectId ?? null,
      params.department ?? null,
      search,
      params.archived ?? null,
      params.queue ?? null,
    ],
  );
  return Number(result.rows[0]?.total ?? 0);
}

export async function findChangeDetailByTenant(params: {
  organisationId: string;
  changeId: string;
  approvedOnly: boolean;
  department?: Department;
}): Promise<ChangeDetail | null> {
  const pool = getDatabasePool();
  const result = await pool.query<ChangeRow>(
    `SELECT
       dc.id,
       dc.comparison_id,
       dc.project_id,
       p.name AS project_name,
       ov.version_number AS old_version_number,
       ov.file_name AS old_file_name,
       nv.version_number AS new_version_number,
       nv.file_name AS new_file_name,
       dc.field,
       dc.change_kind,
       dc.old_value,
       dc.new_value,
       dc.evidence_old,
       dc.evidence_new,
       dc.evidence_verified,
       dc.affected_departments,
       dc.suggested_action,
       dc.impact_type,
       dc.review_status,
       dc.priority,
       dc.designer_note,
       dc.resolved_by_version_id,
       rv.version_number AS resolved_by_version_number,
       dc.resolved_at,
       dc.closed_at,
       dc.created_at,
       dc.updated_at,
       NULL::uuid AS decision_id,
       NULL::uuid AS decision_reviewer_id,
       NULL::text AS decision_reviewer_name,
       NULL::text AS decision_reviewer_email,
       NULL::text AS decision_type,
       NULL::text AS decision_comment,
       NULL::timestamptz AS decision_created_at
     FROM detected_changes dc
     INNER JOIN projects p
       ON p.id = dc.project_id AND p.organisation_id = dc.organisation_id
     INNER JOIN comparisons c
       ON c.id = dc.comparison_id AND c.organisation_id = dc.organisation_id
     INNER JOIN document_versions ov
       ON ov.id = c.old_version_id AND ov.organisation_id = c.organisation_id
     INNER JOIN document_versions nv
       ON nv.id = c.new_version_id AND nv.organisation_id = c.organisation_id
     LEFT JOIN document_versions rv
       ON rv.id = dc.resolved_by_version_id AND rv.organisation_id = dc.organisation_id
     WHERE dc.organisation_id = $1
       AND dc.id = $2
       AND ($3::boolean = FALSE OR dc.review_status = 'APPROVED')
       AND ($4::text IS NULL OR $4 = ANY(dc.affected_departments))
     LIMIT 1`,
    [params.organisationId, params.changeId, params.approvedOnly, params.department ?? null],
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const decisionsResult = await pool.query<DecisionRow>(
    `SELECT
       rd.id,
       rd.change_id,
       rd.reviewer_id,
       u.display_name AS reviewer_name,
       u.email AS reviewer_email,
       rd.decision,
       rd.comment,
       rd.created_at
     FROM review_decisions rd
     INNER JOIN users u
       ON u.id = rd.reviewer_id AND u.organisation_id = rd.organisation_id
     WHERE rd.organisation_id = $1 AND rd.change_id = $2
     ORDER BY rd.created_at DESC`,
    [params.organisationId, params.changeId],
  );

  const decisions = decisionsResult.rows.map(mapDecisionRow);
  return {
    ...mapChangeRow(row),
    latestDecision: decisions[0] ?? null,
    oldFileName: row.old_file_name ?? "",
    newFileName: row.new_file_name ?? "",
    decisions,
  };
}

export type AtomicDecisionResult =
  | { status: "ok"; changeId: string }
  | { status: "not_found" }
  | { status: "conflict"; currentStatus: ReviewStatus };

export async function decideChangeAtomically(params: {
  organisationId: string;
  changeId: string;
  reviewerId: string;
  decision: ReviewDecisionType;
  comment: string | null;
}): Promise<AtomicDecisionResult> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");

    const updated = await client.query<{
      id: string;
      project_id: string;
      field: string;
      old_value: string | null;
      new_value: string | null;
      affected_departments: Department[];
    }>(
      `UPDATE detected_changes
       SET review_status = $3,
           updated_at = NOW()
       WHERE organisation_id = $1
         AND id = $2
         AND review_status = 'PENDING'
       RETURNING id, project_id, field, old_value, new_value, affected_departments`,
      [params.organisationId, params.changeId, params.decision],
    );

    const changed = updated.rows[0];
    if (!changed) {
      const existing = await client.query<{ review_status: ReviewStatus }>(
        `SELECT review_status
         FROM detected_changes
         WHERE organisation_id = $1 AND id = $2
         LIMIT 1`,
        [params.organisationId, params.changeId],
      );
      await client.query("ROLLBACK");
      const row = existing.rows[0];
      if (!row) {
        return { status: "not_found" };
      }
      return { status: "conflict", currentStatus: row.review_status };
    }

    const decisionInsert = await client.query<{ id: string }>(
      `INSERT INTO review_decisions (
         organisation_id,
         change_id,
         reviewer_id,
         decision,
         comment
       )
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [params.organisationId, params.changeId, params.reviewerId, params.decision, params.comment],
    );

    let notificationsCreated = 0;
    const projectResult = await client.query<{ name: string }>(
      `SELECT name FROM projects WHERE organisation_id = $1 AND id = $2 LIMIT 1`,
      [params.organisationId, changed.project_id],
    );
    const projectName = projectResult.rows[0]?.name ?? "Project";

    if (params.decision === "APPROVED") {
      notificationsCreated = await createApprovalNotifications(client, {
        organisationId: params.organisationId,
        changeId: params.changeId,
        projectName,
        field: changed.field,
        oldValue: changed.old_value,
        newValue: changed.new_value,
        affectedDepartments: changed.affected_departments,
        comment: params.comment,
      });
      await client.query(
        `UPDATE detected_changes dc
           SET closed_at = NOW(),
               updated_at = NOW()
           FROM comparisons c
           WHERE c.id = (SELECT comparison_id FROM detected_changes WHERE id = $2 AND organisation_id = $1)
             AND c.organisation_id = $1
             AND dc.organisation_id = $1
             AND dc.review_status = 'REJECTED'
             AND dc.closed_at IS NULL
             AND dc.resolved_by_version_id = c.new_version_id`,
        [params.organisationId, params.changeId],
      );
    } else if (params.comment) {
      notificationsCreated = await createRejectionNotifications(client, {
        organisationId: params.organisationId,
        changeId: params.changeId,
        projectName,
        field: changed.field,
        comment: params.comment,
      });
    }

    await recordAuditEvent(client, {
      organisationId: params.organisationId,
      actorId: params.reviewerId,
      eventType: params.decision === "APPROVED" ? "CHANGE_APPROVED" : "CHANGE_REJECTED",
      targetType: "detected_change",
      targetReference: params.changeId,
      metadata: {
        decisionId: decisionInsert.rows[0]!.id,
        projectId: changed.project_id,
        field: changed.field,
        decision: params.decision,
        affectedDepartments: changed.affected_departments,
        notificationsCreated,
        hasComment: Boolean(params.comment),
      },
    });

    await client.query("COMMIT");
    return { status: "ok", changeId: params.changeId };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function linkCorrectedVersionToChange(params: {
  organisationId: string;
  changeId: string;
  versionId: string;
  priority: number;
  note: string | null;
  actorId: string;
}): Promise<
  | { status: "ok" }
  | { status: "not_found" }
  | { status: "invalid_state" }
  | { status: "invalid_version" }
> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");

    const changeResult = await client.query<{
      id: string;
      project_id: string;
      review_status: ReviewStatus;
      closed_at: Date | null;
      field: string;
    }>(
      `SELECT id, project_id, review_status, closed_at, field
       FROM detected_changes
       WHERE organisation_id = $1 AND id = $2
       FOR UPDATE`,
      [params.organisationId, params.changeId],
    );
    const change = changeResult.rows[0];
    if (!change) {
      await client.query("ROLLBACK");
      return { status: "not_found" };
    }
    if (change.review_status !== "REJECTED" || change.closed_at !== null) {
      await client.query("ROLLBACK");
      return { status: "invalid_state" };
    }

    const versionCheck = await client.query<{ id: string; version_number: number }>(
      `SELECT id, version_number
       FROM document_versions
       WHERE organisation_id = $1 AND project_id = $2 AND id = $3
       LIMIT 1`,
      [params.organisationId, change.project_id, params.versionId],
    );
    const version = versionCheck.rows[0];
    if (!version) {
      await client.query("ROLLBACK");
      return { status: "invalid_version" };
    }

    await client.query(
      `UPDATE detected_changes
       SET resolved_by_version_id = $3,
           priority = $4,
           designer_note = $5,
           resolved_at = NOW(),
           updated_at = NOW()
       WHERE organisation_id = $1 AND id = $2`,
      [params.organisationId, params.changeId, params.versionId, params.priority, params.note],
    );

    const projectResult = await client.query<{ name: string }>(
      `SELECT name FROM projects WHERE organisation_id = $1 AND id = $2 LIMIT 1`,
      [params.organisationId, change.project_id],
    );
    await createReapprovalNotifications(client, {
      organisationId: params.organisationId,
      changeId: params.changeId,
      projectName: projectResult.rows[0]?.name ?? "Project",
      field: change.field,
      versionNumber: version.version_number,
      priority: params.priority,
      note: params.note,
    });

    await recordAuditEvent(client, {
      organisationId: params.organisationId,
      actorId: params.actorId,
      eventType: "CHANGE_REWORK_UPLOADED",
      targetType: "detected_change",
      targetReference: params.changeId,
      metadata: {
        projectId: change.project_id,
        field: change.field,
        versionId: version.id,
        versionNumber: version.version_number,
        priority: params.priority,
        hasNote: Boolean(params.note),
      },
    });

    await client.query("COMMIT");
    return { status: "ok" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function closeRejectedChangeAtomically(params: {
  organisationId: string;
  changeId: string;
  reviewerId: string;
  comment: string | null;
}): Promise<{ status: "ok" } | { status: "not_found" } | { status: "invalid_state" }> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");

    const updated = await client.query<{ id: string; project_id: string; field: string }>(
      `UPDATE detected_changes
       SET closed_at = NOW(),
           updated_at = NOW()
       WHERE organisation_id = $1
         AND id = $2
         AND review_status = 'REJECTED'
         AND closed_at IS NULL
       RETURNING id, project_id, field`,
      [params.organisationId, params.changeId],
    );

    const changed = updated.rows[0];
    if (!changed) {
      const exists = await client.query<{ id: string }>(
        `SELECT id FROM detected_changes WHERE organisation_id = $1 AND id = $2 LIMIT 1`,
        [params.organisationId, params.changeId],
      );
      await client.query("ROLLBACK");
      return exists.rows[0] ? { status: "invalid_state" } : { status: "not_found" };
    }

    await client.query(
      `INSERT INTO review_decisions (organisation_id, change_id, reviewer_id, decision, comment)
       VALUES ($1, $2, $3, 'APPROVED', $4)`,
      [
        params.organisationId,
        params.changeId,
        params.reviewerId,
        params.comment ?? "Corrected revision approved and item archived.",
      ],
    );

    await recordAuditEvent(client, {
      organisationId: params.organisationId,
      actorId: params.reviewerId,
      eventType: "CHANGE_CLOSED",
      targetType: "detected_change",
      targetReference: params.changeId,
      metadata: {
        projectId: changed.project_id,
        field: changed.field,
        hasComment: Boolean(params.comment),
      },
    });

    await client.query("COMMIT");
    return { status: "ok" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateChangePriorityAtomically(params: {
  organisationId: string;
  changeId: string;
  priority: number;
  actorId: string;
}): Promise<{ status: "ok" } | { status: "not_found" } | { status: "invalid_state" }> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");

    const updated = await client.query<{
      id: string;
      project_id: string;
      field: string;
    }>(
      `UPDATE detected_changes
       SET priority = $3,
           updated_at = NOW()
       WHERE organisation_id = $1
         AND id = $2
         AND closed_at IS NULL
         AND review_status IN ('PENDING', 'REJECTED')
       RETURNING id, project_id, field`,
      [params.organisationId, params.changeId, params.priority],
    );

    const changed = updated.rows[0];
    if (!changed) {
      const exists = await client.query<{ id: string }>(
        `SELECT id FROM detected_changes WHERE organisation_id = $1 AND id = $2 LIMIT 1`,
        [params.organisationId, params.changeId],
      );
      await client.query("ROLLBACK");
      return exists.rows[0] ? { status: "invalid_state" } : { status: "not_found" };
    }

    await recordAuditEvent(client, {
      organisationId: params.organisationId,
      actorId: params.actorId,
      eventType: "CHANGE_PRIORITY_UPDATED",
      targetType: "detected_change",
      targetReference: params.changeId,
      metadata: {
        projectId: changed.project_id,
        field: changed.field,
        priority: params.priority,
      },
    });

    await client.query("COMMIT");
    return { status: "ok" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
