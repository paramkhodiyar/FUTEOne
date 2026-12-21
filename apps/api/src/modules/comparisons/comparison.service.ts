import type { ComparisonDetail, ComparisonSummary } from "@briefline/contracts";
import {
  AiAnalysisError,
  defaultComparisonAnalyzer,
  type ComparisonAnalyzer,
} from "../../infrastructure/ai/openai-analyzer.js";
import { getLogger } from "../../infrastructure/logger/logger.js";
import { AppError } from "../../middleware/error-handler.js";
import { findVersionById } from "../documents/document.repository.js";
import { findProjectByTenant } from "../projects/project.repository.js";
import {
  createOrReuseComparisonRecord,
  findComparisonDetail,
  listComparisonsByProject,
  markComparisonProcessing,
  saveComparisonCompleted,
  saveComparisonFailed,
} from "./comparison.repository.js";
import { computeDeterministicDiff, formatDiffSummaryForPrompt } from "./diff.js";
import { validateDetectedChangesEvidence } from "./evidence-validator.js";

async function executeComparisonAnalysis(params: {
  organisationId: string;
  projectId: string;
  comparisonId: string;
  oldText: string;
  newText: string;
  diffSnippet: string;
  analyzer: ComparisonAnalyzer;
  requestId?: string;
}): Promise<void> {
  const claimed = await markComparisonProcessing(params.organisationId, params.comparisonId);
  if (!claimed) {
    return;
  }

  const start = Date.now();
  try {
    // Short-circuit when documents are identical to avoid unnecessary AI token spend.
    if (params.oldText.trim() === params.newText.trim()) {
      await saveComparisonCompleted({
        organisationId: params.organisationId,
        projectId: params.projectId,
        comparisonId: params.comparisonId,
        summary: "No textual differences detected between these versions.",
        aiModel: null,
        changes: [],
      });
      return;
    }

    const analysis = await params.analyzer.analyze({
      oldText: params.oldText,
      newText: params.newText,
      diffSnippet: params.diffSnippet,
    });

    const { validChanges, rejectedCount } = validateDetectedChangesEvidence(
      analysis.output,
      params.oldText,
      params.newText,
    );

    if (analysis.output.changes.length > 0 && validChanges.length === 0) {
      throw new AiAnalysisError(
        "AI_INVALID_RESPONSE",
        "Detected changes could not be verified against the source documents and were blocked from review. Please retry.",
      );
    }

    await saveComparisonCompleted({
      organisationId: params.organisationId,
      projectId: params.projectId,
      comparisonId: params.comparisonId,
      summary: analysis.output.summary,
      aiModel: analysis.model,
      changes: validChanges,
    });

    getLogger().info(
      {
        event: "comparison.completed",
        requestId: params.requestId,
        organisationId: params.organisationId,
        comparisonId: params.comparisonId,
        model: analysis.model,
        changeCount: validChanges.length,
        rejectedUnverifiedCount: rejectedCount,
        durationMs: Date.now() - start,
      },
      "Comparison analysis completed",
    );
  } catch (error) {
    const errorCode =
      error instanceof AiAnalysisError ? error.code : "AI_UPSTREAM_ERROR";
    const errorMessage =
      error instanceof AiAnalysisError
        ? error.message
        : "Comparison analysis failed unexpectedly. Your documents are preserved — please retry.";

    await saveComparisonFailed({
      organisationId: params.organisationId,
      comparisonId: params.comparisonId,
      errorCode,
      errorMessage,
    });

    getLogger().warn(
      {
        event: "comparison.failed",
        requestId: params.requestId,
        organisationId: params.organisationId,
        comparisonId: params.comparisonId,
        errorCode,
        durationMs: Date.now() - start,
      },
      "Comparison analysis failed",
    );
  }
}

export async function startComparison(
  params: {
    organisationId: string;
    projectId: string;
    oldVersionId: string;
    newVersionId: string;
    createdById: string;
    requestId?: string;
  },
  analyzer: ComparisonAnalyzer = defaultComparisonAnalyzer,
): Promise<{ comparison: ComparisonDetail; reused: boolean }> {
  const [oldVersion, newVersion] = await Promise.all([
    findVersionById(params.organisationId, params.projectId, params.oldVersionId),
    findVersionById(params.organisationId, params.projectId, params.newVersionId),
  ]);

  // Return 404 for missing, cross-tenant, OR cross-project version IDs.
  if (!oldVersion || !newVersion) {
    throw new AppError(
      404,
      "NOT_FOUND",
      "Both document versions must exist within the selected project.",
    );
  }

  const diffResult = computeDeterministicDiff(oldVersion.extractedText, newVersion.extractedText);
  const diffSnippet = formatDiffSummaryForPrompt(diffResult);

  const record = await createOrReuseComparisonRecord({
    organisationId: params.organisationId,
    projectId: params.projectId,
    oldVersionId: params.oldVersionId,
    newVersionId: params.newVersionId,
    diffLines: diffResult,
    createdById: params.createdById,
  });

  if (record.created || record.status === "PENDING") {
    await executeComparisonAnalysis({
      organisationId: params.organisationId,
      projectId: params.projectId,
      comparisonId: record.id,
      oldText: oldVersion.extractedText,
      newText: newVersion.extractedText,
      diffSnippet,
      analyzer,
      requestId: params.requestId,
    });
  }

  const detail = await findComparisonDetail(params.organisationId, record.id, false);
  if (!detail) {
    throw new AppError(404, "NOT_FOUND", "Comparison not found.");
  }

  return {
    comparison: detail,
    reused: !record.created,
  };
}

export async function retryComparison(
  params: {
    organisationId: string;
    comparisonId: string;
    requestId?: string;
  },
  analyzer: ComparisonAnalyzer = defaultComparisonAnalyzer,
): Promise<ComparisonDetail> {
  const existing = await findComparisonDetail(params.organisationId, params.comparisonId, false);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Comparison not found.");
  }

  if (existing.status !== "FAILED" && existing.status !== "PENDING") {
    throw new AppError(
      409,
      "CONFLICT",
      "Only pending or failed comparisons can be retried.",
    );
  }

  const diffSnippet = formatDiffSummaryForPrompt(existing.diffLines);
  await executeComparisonAnalysis({
    organisationId: params.organisationId,
    projectId: existing.projectId,
    comparisonId: existing.id,
    oldText: existing.oldVersion.extractedText,
    newText: existing.newVersion.extractedText,
    diffSnippet,
    analyzer,
    requestId: params.requestId,
  });

  const updated = await findComparisonDetail(params.organisationId, existing.id, false);
  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Comparison not found.");
  }
  return updated;
}

export async function getComparisonDetail(
  organisationId: string,
  comparisonId: string,
  approvedOnly: boolean,
): Promise<ComparisonDetail> {
  const detail = await findComparisonDetail(organisationId, comparisonId, approvedOnly);
  if (!detail) {
    throw new AppError(404, "NOT_FOUND", "Comparison not found.");
  }
  return detail;
}

export async function getProjectComparisons(
  organisationId: string,
  projectId: string,
  approvedOnly: boolean,
): Promise<ComparisonSummary[]> {
  const project = await findProjectByTenant(organisationId, projectId);
  if (!project) {
    throw new AppError(404, "NOT_FOUND", "Project not found.");
  }
  return listComparisonsByProject(organisationId, projectId, approvedOnly);
}
