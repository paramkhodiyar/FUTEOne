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
  decideChangeAtomically,
  findChangeDetailByTenant,
  listChangesByTenant,
} from "./change.repository.js";

export async function getAuthorizedChanges(params: {
  organisationId: string;
  role: UserRole;
  query: ListChangesQuery;
}): Promise<ChangeListItem[]> {
  const canReadPending = hasPermission(params.role, "change:read_pending");

  if (!canReadPending) {
    if (params.query.status && params.query.status !== "APPROVED") {
      return [];
    }
    const department = getDepartmentForRole(params.role) ?? undefined;
    return listChangesByTenant({
      organisationId: params.organisationId,
      status: "APPROVED",
      projectId: params.query.projectId,
      department,
      limit: params.query.limit,
      offset: params.query.offset,
    });
  }

  return listChangesByTenant({
    organisationId: params.organisationId,
    status: params.query.status,
    projectId: params.query.projectId,
    department: params.query.department,
    limit: params.query.limit,
    offset: params.query.offset,
  });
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
