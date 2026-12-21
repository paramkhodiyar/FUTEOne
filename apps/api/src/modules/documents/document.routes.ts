import {
  projectIdParamSchema,
  versionIdParamSchema,
  type ApiSuccessResponse,
  type DocumentVersionDetail,
  type DocumentVersionSummary,
} from "@futeone/contracts";
import { Router, type NextFunction, type Request, type Response } from "express";
import multer, { MulterError } from "multer";
import { getEnv } from "../../config/env.js";
import { getLogger } from "../../infrastructure/logger/logger.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { requireCsrf } from "../../middleware/csrf.js";
import { AppError } from "../../middleware/error-handler.js";
import { uploadRateLimiter } from "../../middleware/rate-limit.js";
import { DOCX_MIME_TYPE } from "./document-parser.js";
import {
  downloadProjectVersion,
  getProjectVersionDetail,
  getProjectVersions,
  uploadDocumentVersion,
} from "./document.service.js";

export const documentRouter = Router();

function singleFileUpload(req: Request, res: Response, next: NextFunction): void {
  const env = getEnv();
  const uploader = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: env.maxUploadBytes,
      files: 1,
      fields: 5,
    },
  }).single("file");

  uploader(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        const maxMb = Math.round((env.maxUploadBytes / (1024 * 1024)) * 10) / 10;
        next(
          new AppError(400, "BAD_REQUEST", `File exceeds the maximum size limit of ${maxMb} MB.`),
        );
        return;
      }
      next(new AppError(400, "BAD_REQUEST", "Invalid file upload request."));
      return;
    }
    next(err);
  });
}

documentRouter.get(
  "/projects/:projectId/versions",
  authenticate,
  requirePermission("project:read"),
  async (req, res) => {
    const { projectId } = projectIdParamSchema.parse(req.params);
    const versions = await getProjectVersions(req.tenant!.organisationId, projectId);
    const payload: ApiSuccessResponse<DocumentVersionSummary[]> = {
      success: true,
      data: versions,
    };
    res.status(200).json(payload);
  },
);

documentRouter.get(
  "/projects/:projectId/versions/:versionId",
  authenticate,
  requirePermission("project:read"),
  async (req, res) => {
    const { projectId, versionId } = versionIdParamSchema.parse(req.params);
    const version = await getProjectVersionDetail(req.tenant!.organisationId, projectId, versionId);
    const payload: ApiSuccessResponse<DocumentVersionDetail> = {
      success: true,
      data: version,
    };
    res.status(200).json(payload);
  },
);

documentRouter.get(
  "/projects/:projectId/versions/:versionId/download",
  authenticate,
  requirePermission("project:read"),
  async (req, res) => {
    const { projectId, versionId } = versionIdParamSchema.parse(req.params);
    const file = await downloadProjectVersion(req.tenant!.organisationId, projectId, versionId);
    const safeName = file.fileName.replace(/["\\\r\n]/g, "_");
    const contentType =
      file.mimeType === "application/pdf"
        ? "application/pdf"
        : file.mimeType === DOCX_MIME_TYPE
          ? DOCX_MIME_TYPE
          : "text/plain; charset=utf-8";

    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(file.content);
  },
);

documentRouter.post(
  "/projects/:projectId/versions",
  authenticate,
  requireCsrf,
  requirePermission("document:upload"),
  uploadRateLimiter,
  singleFileUpload,
  async (req, res) => {
    const { projectId } = projectIdParamSchema.parse(req.params);
    if (!req.file) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Select a .txt, text-based .pdf, or .docx file to upload.",
      );
    }

    const version = await uploadDocumentVersion({
      organisationId: req.tenant!.organisationId,
      projectId,
      uploadedById: req.auth!.userId,
      file: req.file,
    });

    // Log safe metadata ONLY — never document contents or extracted text.
    getLogger().info(
      {
        event: "document.version_uploaded",
        requestId: req.requestId,
        organisationId: req.tenant!.organisationId,
        projectId,
        versionId: version.id,
        versionNumber: version.versionNumber,
        mimeType: version.mimeType,
        sizeBytes: version.sizeBytes,
        uploadedById: req.auth!.userId,
      },
      "Document version uploaded",
    );

    const payload: ApiSuccessResponse<DocumentVersionDetail> = {
      success: true,
      data: version,
    };
    res.status(201).json(payload);
  },
);
