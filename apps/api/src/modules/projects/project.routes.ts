import {
  listProjectsQuerySchema,
  projectIdParamSchema,
  type ApiSuccessResponse,
  type ProjectSummary,
} from "@futeone/contracts";
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { AppError } from "../../middleware/error-handler.js";
import {
  countProjectsByTenant,
  findProjectByTenant,
  listProjectsByTenant,
} from "./project.repository.js";

export const projectRouter = Router();

projectRouter.get(
  "/projects",
  authenticate,
  requirePermission("project:read"),
  async (req, res) => {
    const query = listProjectsQuerySchema.parse(req.query);
    const [projects, total] = await Promise.all([
      listProjectsByTenant(req.tenant!.organisationId, query),
      countProjectsByTenant(req.tenant!.organisationId, query.q),
    ]);
    res.setHeader("X-Total-Count", String(total));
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
