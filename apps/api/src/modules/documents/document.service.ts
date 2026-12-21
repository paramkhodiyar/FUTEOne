import { randomUUID } from "node:crypto";
import type { DocumentVersionDetail, DocumentVersionSummary } from "@futeone/contracts";
import { privateStorage } from "../../infrastructure/storage/local-storage.js";
import { AppError } from "../../middleware/error-handler.js";
import { findProjectByTenant } from "../projects/project.repository.js";
import { validateAndExtractDocument, type AllowedMimeType } from "./document-parser.js";
import {
  findVersionById,
  findVersionForDownload,
  insertNextDocumentVersion,
  listVersionsByProject,
} from "./document.repository.js";

export async function getProjectVersions(
  organisationId: string,
  projectId: string,
): Promise<DocumentVersionSummary[]> {
  const project = await findProjectByTenant(organisationId, projectId);
  if (!project) {
    throw new AppError(404, "NOT_FOUND", "Project not found.");
  }
  return listVersionsByProject(organisationId, projectId);
}

export async function getProjectVersionDetail(
  organisationId: string,
  projectId: string,
  versionId: string,
): Promise<DocumentVersionDetail> {
  const version = await findVersionById(organisationId, projectId, versionId);
  if (!version) {
    throw new AppError(404, "NOT_FOUND", "Document version not found.");
  }
  return version;
}

export async function downloadProjectVersion(
  organisationId: string,
  projectId: string,
  versionId: string,
): Promise<{
  fileName: string;
  mimeType: AllowedMimeType;
  content: Buffer;
}> {
  const version = await findVersionForDownload(organisationId, projectId, versionId);
  if (!version) {
    throw new AppError(404, "NOT_FOUND", "Document version not found.");
  }

  try {
    const content = await privateStorage.read(version.storageKey);
    return {
      fileName: version.fileName,
      mimeType: version.mimeType,
      content,
    };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      throw new AppError(404, "NOT_FOUND", "Original file is no longer available in storage.");
    }
    throw error;
  }
}

export async function uploadDocumentVersion(params: {
  organisationId: string;
  projectId: string;
  uploadedById: string;
  file: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  };
}): Promise<DocumentVersionDetail> {
  const project = await findProjectByTenant(params.organisationId, params.projectId);
  if (!project) {
    throw new AppError(404, "NOT_FOUND", "Project not found.");
  }

  const parsed = await validateAndExtractDocument(params.file);
  const storageKey = `${params.organisationId}/${params.projectId}/${randomUUID()}${parsed.extension}`;

  await privateStorage.save(storageKey, params.file.buffer);
  try {
    const version = await insertNextDocumentVersion({
      organisationId: params.organisationId,
      projectId: params.projectId,
      uploadedById: params.uploadedById,
      fileName: parsed.sanitizedFileName,
      mimeType: parsed.mimeType,
      sizeBytes: parsed.sizeBytes,
      sha256: parsed.sha256,
      storageKey,
      extractedText: parsed.extractedText,
    });

    if (!version) {
      await privateStorage.delete(storageKey);
      throw new AppError(404, "NOT_FOUND", "Project not found.");
    }
    return version;
  } catch (error) {
    await privateStorage.delete(storageKey).catch(() => undefined);
    throw error;
  }
}
