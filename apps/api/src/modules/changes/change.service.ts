import {
  getDepartmentForRole,
  hasPermission,
  type ChangeDetail,
  type ChangeListItem,
  type ListChangesQuery,
  type ReviewDecisionType,
  type UserRole,
} from "@futeone/contracts";
import { getLogger } from "../../infrastructure/logger/logger.js";
import { AppError } from "../../middleware/error-handler.js";
import { findOrganisationByTenant } from "../organisations/organisation.repository.js";
import {
  closeRejectedChangeAtomically,
  countChangesByTenant,
  decideChangeAtomically,
  findChangeDetailByTenant,
  linkCorrectedVersionToChange,
  listChangesByTenant,
  updateChangePriorityAtomically,
} from "./change.repository.js";

export async function getAuthorizedChangesWithCount(params: {
  organisationId: string;
  role: UserRole;
  query: ListChangesQuery;
}): Promise<{ items: ChangeListItem[]; total: number }> {
  const canReadPending = hasPermission(params.role, "change:read_pending");

  if (!canReadPending) {
    if (params.query.status && params.query.status !== "APPROVED") {
      return { items: [], total: 0 };
    }
    const department = getDepartmentForRole(params.role) ?? undefined;
    const [items, total] = await Promise.all([
      listChangesByTenant({
        organisationId: params.organisationId,
        status: "APPROVED",
        projectId: params.query.projectId,
        department,
        q: params.query.q,
        archived: params.query.archived,
        sort: params.query.sort,
        limit: params.query.limit,
        offset: params.query.offset,
      }),
      countChangesByTenant({
        organisationId: params.organisationId,
        status: "APPROVED",
        projectId: params.query.projectId,
        department,
        q: params.query.q,
        archived: params.query.archived,
      }),
    ]);
    return { items, total };
  }

  const [items, total] = await Promise.all([
    listChangesByTenant({
      organisationId: params.organisationId,
      status: params.query.status,
      queue: params.query.queue,
      projectId: params.query.projectId,
      department: params.query.department,
      q: params.query.q,
      archived: params.query.archived,
      sort: params.query.sort,
      limit: params.query.limit,
      offset: params.query.offset,
    }),
    countChangesByTenant({
      organisationId: params.organisationId,
      status: params.query.status,
      queue: params.query.queue,
      projectId: params.query.projectId,
      department: params.query.department,
      q: params.query.q,
      archived: params.query.archived,
    }),
  ]);
  return { items, total };
}

export async function getAuthorizedChanges(params: {
  organisationId: string;
  role: UserRole;
  query: ListChangesQuery;
}): Promise<ChangeListItem[]> {
  const { items } = await getAuthorizedChangesWithCount(params);
  return items;
}

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = CSV_FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatChangesCsv(items: ChangeListItem[]): string {
  const headers = [
    "Project",
    "From Version",
    "To Version",
    "Field",
    "Kind",
    "Previous Value",
    "New Value",
    "Impact Type",
    "Affected Departments",
    "Review Status",
    "Suggested Action",
    "Latest Decision By",
    "Latest Decision Comment",
    "Created At",
  ];

  const rows = items.map((item) => [
    item.projectName,
    `v${item.oldVersionNumber}`,
    `v${item.newVersionNumber}`,
    item.field,
    item.changeKind,
    item.oldValue ?? "",
    item.newValue ?? "",
    item.impactType,
    item.affectedDepartments.join("; "),
    item.reviewStatus,
    item.suggestedAction,
    item.latestDecision?.reviewerName ?? "",
    item.latestDecision?.comment ?? "",
    item.createdAt,
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
}

export async function getAuthorizedChangeDetail(params: {
  organisationId: string;
  role: UserRole;
  changeId: string;
}): Promise<ChangeDetail> {
  const canReadPending = hasPermission(params.role, "change:read_pending");
  const department = !canReadPending ? (getDepartmentForRole(params.role) ?? undefined) : undefined;

  const detail = await findChangeDetailByTenant({
    organisationId: params.organisationId,
    changeId: params.changeId,
    approvedOnly: !canReadPending,
    department,
  });

  if (!detail) {
    throw new AppError(404, "NOT_FOUND", "Change not found.");
  }

  return detail;
}

export async function submitChangeDecision(params: {
  organisationId: string;
  changeId: string;
  reviewerId: string;
  reviewerRole: UserRole;
  decision: ReviewDecisionType;
  comment?: string;
  requestId?: string;
}): Promise<ChangeDetail> {
  const trimmedComment = params.comment?.trim() || null;

  const organisation = await findOrganisationByTenant(params.organisationId);
  if (!organisation) {
    throw new AppError(404, "NOT_FOUND", "Organisation not found.");
  }

  const requireComment =
    organisation.settings.requireDecisionComment === true || params.decision === "REJECTED";
  if (requireComment && !trimmedComment) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      params.decision === "REJECTED"
        ? "A comment is required when rejecting a change."
        : "A comment is required by your organisation's approval settings.",
    );
  }

  const outcome = await decideChangeAtomically({
    organisationId: params.organisationId,
    changeId: params.changeId,
    reviewerId: params.reviewerId,
    decision: params.decision,
    comment: trimmedComment,
  });

  if (outcome.status === "not_found") {
    throw new AppError(404, "NOT_FOUND", "Change not found.");
  }

  if (outcome.status === "conflict") {
    throw new AppError(
      409,
      "CONFLICT",
      `This change has already been ${outcome.currentStatus.toLowerCase()}.`,
    );
  }

  getLogger().info(
    {
      event: params.decision === "APPROVED" ? "change.approved" : "change.rejected",
      requestId: params.requestId,
      organisationId: params.organisationId,
      changeId: params.changeId,
      reviewerId: params.reviewerId,
    },
    "Change review decision recorded",
  );

  return getAuthorizedChangeDetail({
    organisationId: params.organisationId,
    role: params.reviewerRole,
    changeId: params.changeId,
  });
}

export async function resolveRejectedChange(params: {
  organisationId: string;
  changeId: string;
  versionId: string;
  priority: number;
  note?: string;
  actorId: string;
  actorRole: UserRole;
  requestId?: string;
}): Promise<ChangeDetail> {
  const outcome = await linkCorrectedVersionToChange({
    organisationId: params.organisationId,
    changeId: params.changeId,
    versionId: params.versionId,
    priority: params.priority,
    note: params.note?.trim() || null,
    actorId: params.actorId,
  });

  if (outcome.status === "not_found") {
    throw new AppError(404, "NOT_FOUND", "Change not found.");
  }
  if (outcome.status === "invalid_state") {
    throw new AppError(409, "CONFLICT", "Only open rejected changes can receive rework.");
  }
  if (outcome.status === "invalid_version") {
    throw new AppError(400, "BAD_REQUEST", "Corrected version must belong to the same project.");
  }

  getLogger().info(
    {
      event: "change.rework_uploaded",
      requestId: params.requestId,
      organisationId: params.organisationId,
      changeId: params.changeId,
      versionId: params.versionId,
      actorId: params.actorId,
    },
    "Corrected version linked to rejected change",
  );

  return getAuthorizedChangeDetail({
    organisationId: params.organisationId,
    role: params.actorRole,
    changeId: params.changeId,
  });
}

export async function closeRejectedChange(params: {
  organisationId: string;
  changeId: string;
  reviewerId: string;
  reviewerRole: UserRole;
  comment?: string;
  requestId?: string;
}): Promise<ChangeDetail> {
  const outcome = await closeRejectedChangeAtomically({
    organisationId: params.organisationId,
    changeId: params.changeId,
    reviewerId: params.reviewerId,
    comment: params.comment?.trim() || null,
  });

  if (outcome.status === "not_found") {
    throw new AppError(404, "NOT_FOUND", "Change not found.");
  }
  if (outcome.status === "invalid_state") {
    throw new AppError(409, "CONFLICT", "Only open rejected changes can be closed and archived.");
  }

  getLogger().info(
    {
      event: "change.closed",
      requestId: params.requestId,
      organisationId: params.organisationId,
      changeId: params.changeId,
      reviewerId: params.reviewerId,
    },
    "Rejected change closed and archived",
  );

  return getAuthorizedChangeDetail({
    organisationId: params.organisationId,
    role: params.reviewerRole,
    changeId: params.changeId,
  });
}

export async function updateChangePriority(params: {
  organisationId: string;
  changeId: string;
  priority: number;
  actorId: string;
  actorRole: UserRole;
  requestId?: string;
}): Promise<ChangeDetail> {
  const outcome = await updateChangePriorityAtomically({
    organisationId: params.organisationId,
    changeId: params.changeId,
    priority: params.priority,
    actorId: params.actorId,
  });

  if (outcome.status === "not_found") {
    throw new AppError(404, "NOT_FOUND", "Change not found.");
  }
  if (outcome.status === "invalid_state") {
    throw new AppError(
      409,
      "CONFLICT",
      "Priority can only be updated on open pending or rejected changes.",
    );
  }

  getLogger().info(
    {
      event: "change.priority_updated",
      requestId: params.requestId,
      organisationId: params.organisationId,
      changeId: params.changeId,
      priority: params.priority,
      actorId: params.actorId,
    },
    "Change priority updated",
  );

  return getAuthorizedChangeDetail({
    organisationId: params.organisationId,
    role: params.actorRole,
    changeId: params.changeId,
  });
}
