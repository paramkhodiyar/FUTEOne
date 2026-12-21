"use client";

import type { ChangeListItem, ComparisonSummary, DocumentVersionSummary } from "@futeone/contracts";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  FileDiff,
  FileText,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  MessageSquareText,
  Sparkles,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { formatBytes, formatFileTypeLabel } from "@/components/documents/version-preview-pane";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiClientError, downloadApiFile } from "@/lib/api-client";
import { cn } from "@/lib/utils";

export interface InteractiveVersionGraphProps {
  projectId: string;
  versions: DocumentVersionSummary[];
  comparisons: ComparisonSummary[];
  changes: ChangeListItem[];
  selectedVersionId: string | null;
  onSelectVersion: (versionId: string) => void;
}

export function InteractiveVersionGraph({
  projectId,
  versions,
  comparisons,
  changes,
  selectedVersionId,
  onSelectVersion,
}: InteractiveVersionGraphProps) {
  const [hoveredChange, setHoveredChange] = useState<ChangeListItem | null>(null);
  const [hoveredVersionId, setHoveredVersionId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const orderedVersions = [...versions].sort((a, b) => a.versionNumber - b.versionNumber);
  const latestVersionNumber = orderedVersions[orderedVersions.length - 1]?.versionNumber ?? 0;

  async function handleDownload(version: DocumentVersionSummary) {
    setDownloadingId(version.id);
    try {
      await downloadApiFile(
        `/projects/${projectId}/versions/${version.id}/download`,
        version.fileName,
      );
      toast.success(`Downloaded ${version.fileName}`);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Download failed. Please try again.",
      );
    } finally {
      setDownloadingId(null);
    }
  }

  if (orderedVersions.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-canvas px-6 py-12 text-center">
        <GitBranch className="mx-auto mb-2 h-6 w-6 text-text-secondary" aria-hidden="true" />
        <p className="text-sm font-medium text-text-primary">No versions uploaded yet</p>
        <p className="mt-1 text-xs text-text-secondary">
          Upload a `.txt`, text-based `.pdf`, or `.docx` brief inside the project to build the
          revision graph.
        </p>
      </div>
    );
  }

  const activeHoveredVersion =
    hoveredVersionId !== null
      ? (orderedVersions.find((v) => v.id === hoveredVersionId) ?? null)
      : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="relative overflow-x-auto rounded-xl border border-border bg-canvas/70 px-5 py-6">
        <div className="flex min-w-max items-center gap-0">
          {orderedVersions.map((version, index) => {
            const isLatest = version.versionNumber === latestVersionNumber;
            const isSelected = selectedVersionId === version.id;
            const isHovered = hoveredVersionId === version.id;
            const nextVersion = orderedVersions[index + 1];
            const linkComparisons = nextVersion
              ? comparisons.filter(
                  (c) => c.oldVersionId === version.id && c.newVersionId === nextVersion.id,
                )
              : [];
            const primaryLink = linkComparisons[0] ?? null;
            const linkChanges = primaryLink
              ? changes.filter((ch) => ch.comparisonId === primaryLink.id)
              : [];
            const approvedCount = linkChanges.filter((c) => c.reviewStatus === "APPROVED").length;
            const pendingCount = linkChanges.filter((c) => c.reviewStatus === "PENDING").length;
            const rejectedCount = linkChanges.filter((c) => c.reviewStatus === "REJECTED").length;

            return (
              <div key={version.id} className="flex items-center">
                <div
                  className="flex w-52 flex-col items-center gap-2.5"
                  onMouseEnter={() => setHoveredVersionId(version.id)}
                  onMouseLeave={() => setHoveredVersionId(null)}
                >
                  <button
                    type="button"
                    onClick={() => onSelectVersion(version.id)}
                    onFocus={() => setHoveredVersionId(version.id)}
                    className={cn(
                      "group relative flex w-full flex-col items-start gap-2 rounded-xl border bg-surface p-3.5 text-left transition-all duration-200",
                      isSelected
                        ? "border-sage-strong shadow-md ring-2 ring-sage-soft"
                        : isHovered
                          ? "border-sage shadow-sm -translate-y-0.5"
                          : "border-border hover:border-sage/70",
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold",
                          isSelected
                            ? "border-sage-strong bg-sage-strong text-white"
                            : isLatest
                              ? "border-sage/60 bg-sage-soft text-sage-strong"
                              : "border-border bg-surface-subtle text-text-secondary",
                        )}
                      >
                        <GitCommitHorizontal className="h-3 w-3" aria-hidden="true" />v
                        {version.versionNumber}
                      </span>
                      <Badge variant="neutral" className="px-1.5 py-0 text-[10px]">
                        <FileText className="h-2.5 w-2.5" aria-hidden="true" />
                        {formatFileTypeLabel(version.mimeType)}
                      </Badge>
                    </div>

                    <p className="w-full truncate text-xs font-semibold text-text-primary">
                      {version.fileName}
                    </p>

                    <div className="flex w-full items-center justify-between text-[11px] text-text-secondary">
                      <span className="truncate">{version.uploadedBy.displayName}</span>
                      <span className="shrink-0">{formatBytes(version.sizeBytes)}</span>
                    </div>
                  </button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-text-secondary hover:text-text-primary"
                    onClick={() => void handleDownload(version)}
                    disabled={downloadingId === version.id}
                  >
                    {downloadingId === version.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="h-3 w-3" aria-hidden="true" />
                    )}
                    Download v{version.versionNumber}
                  </Button>
                </div>

                {nextVersion ? (
                  <div className="flex w-44 shrink-0 flex-col items-center gap-2 px-1">
                    {primaryLink ? (
                      <Link
                        href={`/comparisons/${primaryLink.id}`}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-text-primary shadow-xs transition-all hover:border-sage hover:bg-sage-soft/60"
                      >
                        <FileDiff className="h-3 w-3 text-sage-strong" aria-hidden="true" />
                        <span>
                          {linkChanges.length} {linkChanges.length === 1 ? "change" : "changes"}
                        </span>
                        <ArrowRight className="h-3 w-3 text-text-secondary" aria-hidden="true" />
                      </Link>
                    ) : (
                      <span className="rounded-full border border-dashed border-border bg-canvas px-2.5 py-0.5 text-[10px] text-text-secondary">
                        Not compared
                      </span>
                    )}

                    <svg viewBox="0 0 160 16" className="h-4 w-full" aria-hidden="true">
                      <line
                        x1="2"
                        y1="8"
                        x2="152"
                        y2="8"
                        stroke={primaryLink ? "#53604a" : "#dedad1"}
                        strokeWidth="2"
                        strokeDasharray={primaryLink ? undefined : "5 5"}
                      />
                      <polygon
                        points="158,8 148,3 148,13"
                        fill={primaryLink ? "#53604a" : "#b8b4aa"}
                      />
                    </svg>

                    {linkChanges.length > 0 ? (
                      <div className="flex items-center gap-1.5 text-[10px] font-medium">
                        {approvedCount > 0 ? (
                          <span className="inline-flex items-center gap-0.5 text-sage-strong">
                            <span className="h-1.5 w-1.5 rounded-full bg-sage-strong" />
                            {approvedCount}
                          </span>
                        ) : null}
                        {pendingCount > 0 ? (
                          <span className="inline-flex items-center gap-0.5 text-clay-strong">
                            <span className="h-1.5 w-1.5 rounded-full bg-clay-strong" />
                            {pendingCount}
                          </span>
                        ) : null}
                        {rejectedCount > 0 ? (
                          <span className="inline-flex items-center gap-0.5 text-error">
                            <span className="h-1.5 w-1.5 rounded-full bg-error" />
                            {rejectedCount}
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <span className="h-3.5" aria-hidden="true" />
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <div
        className={cn(
          "min-h-[5.5rem] rounded-xl border px-4 py-3.5 transition-all duration-200",
          hoveredChange
            ? "border-sage/70 bg-surface shadow-sm"
            : activeHoveredVersion
              ? "border-border bg-surface/90"
              : "border-dashed border-border bg-surface/50",
        )}
      >
        {hoveredChange ? (
          <div className="animate-futeone-page-enter flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-text-primary">
                  {hoveredChange.field}
                </span>
                <Badge
                  variant={
                    hoveredChange.reviewStatus === "APPROVED"
                      ? "approved"
                      : hoveredChange.reviewStatus === "REJECTED"
                        ? "error"
                        : "pending"
                  }
                >
                  {hoveredChange.reviewStatus === "APPROVED" ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  ) : hoveredChange.reviewStatus === "REJECTED" ? (
                    <XCircle className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Clock className="h-3 w-3" aria-hidden="true" />
                  )}
                  {hoveredChange.reviewStatus}
                </Badge>
                <Badge variant={hoveredChange.impactType === "INFERRED" ? "inferred" : "neutral"}>
                  {hoveredChange.impactType === "INFERRED" ? (
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                  ) : null}
                  {hoveredChange.impactType === "INFERRED" ? "Inferred impact" : "Explicit"}
                </Badge>
                <span className="text-xs text-text-secondary">
                  v{hoveredChange.oldVersionNumber} → v{hoveredChange.newVersionNumber}
                </span>
              </div>

              <p className="text-xs text-text-primary">
                <span className="text-text-secondary">
                  {hoveredChange.oldValue || "Not present"}
                </span>
                <span className="mx-1.5 text-text-secondary">→</span>
                <span className="font-medium">{hoveredChange.newValue || "Removed"}</span>
              </p>

              {hoveredChange.latestDecision?.comment ? (
                <p
                  className={cn(
                    "inline-flex items-start gap-1.5 rounded-md border px-2.5 py-1.5 text-xs",
                    hoveredChange.reviewStatus === "REJECTED"
                      ? "border-error/30 bg-error-soft text-error"
                      : "border-sage/40 bg-sage-soft/70 text-sage-strong",
                  )}
                >
                  <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">
                      {hoveredChange.latestDecision.reviewerName}:
                    </strong>{" "}
                    {hoveredChange.latestDecision.comment}
                  </span>
                </p>
              ) : (
                <p className="text-xs text-text-secondary">
                  Suggested action: {hoveredChange.suggestedAction}
                </p>
              )}
            </div>

            <span className="shrink-0 text-xs font-medium text-sage-strong">
              Click chip to inspect →
            </span>
          </div>
        ) : activeHoveredVersion ? (
          <div className="animate-futeone-page-enter flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-text-primary">
                v{activeHoveredVersion.versionNumber} · {activeHoveredVersion.fileName}
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">
                {formatFileTypeLabel(activeHoveredVersion.mimeType)} ·{" "}
                {formatBytes(activeHoveredVersion.sizeBytes)} · Uploaded by{" "}
                {activeHoveredVersion.uploadedBy.displayName} ·{" "}
                {new Date(activeHoveredVersion.createdAt).toLocaleString()}
              </p>
            </div>
            <span className="text-xs text-text-secondary">
              Click node to preview extracted brief below
            </span>
          </div>
        ) : (
          <div className="flex h-full items-center gap-2 text-xs text-text-secondary">
            <MessageSquareText className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Hover or focus any version node or change chip below to preview reviewer comments,
              evidence deltas, and file metadata live.
            </span>
          </div>
        )}
      </div>

      {changes.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Traced changes across revisions ({changes.length})
            </h3>
            <span className="text-xs text-text-secondary">
              Hover to read reviewer comments · Click to open full history
            </span>
          </div>
          <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto rounded-lg border border-border bg-surface p-3.5">
            {changes.map((change) => (
              <Link
                key={change.id}
                href={`/changes/${change.id}`}
                onMouseEnter={() => setHoveredChange(change)}
                onMouseLeave={() => setHoveredChange(null)}
                onFocus={() => setHoveredChange(change)}
                onBlur={() => setHoveredChange(null)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-150 hover:-translate-y-0.5 hover:shadow-xs",
                  change.reviewStatus === "APPROVED"
                    ? "border-sage/50 bg-sage-soft/75 text-sage-strong hover:border-sage-strong"
                    : change.reviewStatus === "REJECTED"
                      ? "border-error/40 bg-error-soft text-error hover:border-error"
                      : "border-clay/50 bg-clay-soft/80 text-clay-strong hover:border-clay-strong",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-2 w-2 rounded-full",
                    change.reviewStatus === "APPROVED"
                      ? "bg-sage-strong"
                      : change.reviewStatus === "REJECTED"
                        ? "bg-error"
                        : "bg-clay-strong",
                  )}
                />
                <span>{change.field}</span>
                <span className="opacity-70">
                  v{change.oldVersionNumber}→v{change.newVersionNumber}
                </span>
                {change.latestDecision?.comment ? (
                  <MessageSquareText className="h-3 w-3 opacity-80" aria-hidden="true" />
                ) : null}
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
