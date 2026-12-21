import {
  projectIdParamSchema,
  type ApiSuccessResponse,
  type ProjectSummary,
} from "@briefline/contracts";
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { AppError } from "../../middleware/error-handler.js";
import { findProjectByTenant, listProjectsByTenant } from "./project.repository.js";

export const projectRouter = Router();

projectRouter.get(
  "/projects",
  authenticate,
  requirePermission("project:read"),
  async (req, res) => {
    const projects = await listProjectsByTenant(req.tenant!.organisationId);
    const payload: ApiSuccessResponse<ProjectSummary[]> = {
      success: true,
      data: projects,
    };
    res.status(200).json(payload);
  },
);

projectRouter.get(
  "/projects/:projectId",
  authenticate,
  requirePermission("project:read"),
  async (req, res) => {
    const { projectId } = projectIdParamSchema.parse(req.params);
    const project = await findProjectByTenant(req.tenant!.organisationId, projectId);
    if (!project) {
      throw new AppError(404, "NOT_FOUND", "Project not found.");
    }

    const payload: ApiSuccessResponse<ProjectSummary> = {
      success: true,
      data: project,
    };
    res.status(200).json(payload);
  },
);
