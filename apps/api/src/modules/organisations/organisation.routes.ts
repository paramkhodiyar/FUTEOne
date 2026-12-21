import {
  updateOrganisationSettingsSchema,
  type ApiSuccessResponse,
  type OrganisationSummary,
} from "@futeone/contracts";
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { requireCsrf } from "../../middleware/csrf.js";
import { AppError } from "../../middleware/error-handler.js";
import { findOrganisationByTenant, updateOrganisationSettings } from "./organisation.repository.js";

export const organisationRouter = Router();

organisationRouter.get(
  "/organisation",
  authenticate,
  requirePermission("organisation:read"),
  async (req, res) => {
    const organisation = await findOrganisationByTenant(req.tenant!.organisationId);
    if (!organisation) {
      throw new AppError(404, "NOT_FOUND", "Organisation not found.");
    }

    const payload: ApiSuccessResponse<OrganisationSummary> = {
      success: true,
      data: organisation,
    };
    res.status(200).json(payload);
  },
);

organisationRouter.patch(
  "/organisation/settings",
  authenticate,
  requireCsrf,
  requirePermission("change:approve"),
  async (req, res) => {
    const input = updateOrganisationSettingsSchema.parse(req.body ?? {});
    const updated = await updateOrganisationSettings(req.tenant!.organisationId, input);
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "Organisation not found.");
    }

    const payload: ApiSuccessResponse<OrganisationSummary> = {
      success: true,
      data: updated,
    };
    res.status(200).json(payload);
  },
);
