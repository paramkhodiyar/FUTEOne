import type { ApiSuccessResponse, OrganisationSummary } from "@briefline/contracts";
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { AppError } from "../../middleware/error-handler.js";
import { findOrganisationByTenant } from "./organisation.repository.js";

export const organisationRouter = Router();

/**
 * Returns the authenticated user's own organisation configuration.
 * Never accepts a client-supplied organisationId as authority.
 */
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
