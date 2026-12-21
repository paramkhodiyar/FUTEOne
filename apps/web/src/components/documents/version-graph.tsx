"use client";

import type { ComparisonSummary, DocumentVersionSummary } from "@futeone/contracts";
import { ArrowRight, Download, FileText, GitCommitHorizontal, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiClientError, downloadApiFile } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { formatBytes, formatFileTypeLabel } from "./version-preview-pane";

export interface VersionGraphProps {
  projectId: string;
  versions: DocumentVersionSummary[];
  comparisons: ComparisonSummary[];
  selectedVersionId: string | null;
  onSelectVersion: (versionId: string) => void;
}

export function VersionGraph({
  projectId,
  versions,
  comparisons,
  selectedVersionId,
  onSelectVersion,
}: VersionGraphProps) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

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

  if (versions.length === 0) {
    return <p className="text-sm text-text-secondary">No versions recorded yet.</p>;
  }

  return (
    <div className="max-h-[26rem] overflow-y-auto pr-1">
      <ol className="relative flex flex-col">
        {versions.map((version, index) => {
          const isLatest = index === 0;
          const isLast = index === versions.length - 1;
          const isSelected = selectedVersionId === version.id;
          const outgoingComparisons = comparisons.filter((c) => c.newVersionId === version.id);

          return (
            <li key={version.id} className="relative flex gap-3 pb-4 last:pb-0">
              <div className="relative flex w-7 shrink-0 flex-col items-center">
                {!isLast ? (
                  <span aria-hidden="true" className="absolute top-6 bottom-0 w-0.5 bg-border" />
                ) : null}
                <button
                  type="button"
                  onClick={() => onSelectVersion(version.id)}
                  aria-label={`Inspect version ${version.versionNumber}`}
                  className={cn(
                    "relative z-10 mt-1 flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-semibold transition-all duration-200",
                    isSelected
                      ? "border-sage-strong bg-sage-strong text-white ring-4 ring-sage-soft"
                      : isLatest
                        ? "border-sage-strong bg-sage-soft text-sage-strong hover:bg-sage-strong hover:text-white"
                        : "border-border bg-surface text-text-secondary hover:border-sage hover:text-text-primary",
                  )}
                >
                  v{version.versionNumber}
                </button>
              </div>

              <div
                className={cn(
                  "min-w-0 flex-1 rounded-lg border px-4 py-3 transition-all duration-200",
                  isSelected
                    ? "border-sage bg-sage-soft/55 shadow-sm"
                    : "border-border bg-surface hover:border-sage/70 hover:bg-surface-subtle/40",
                )}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => onSelectVersion(version.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-text-primary">
                        {version.fileName}
                      </span>
                      <Badge variant={isLatest ? "approved" : "neutral"}>
                        {isLatest ? "Latest" : `v${version.versionNumber}`}
                      </Badge>
                      <Badge variant="neutral">
                        <FileText className="h-3 w-3" aria-hidden="true" />
                        {formatFileTypeLabel(version.mimeType)}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-text-secondary">
                      {formatBytes(version.sizeBytes)} · {version.uploadedBy.displayName} ·{" "}
                      {new Date(version.createdAt).toLocaleString()}
                    </p>
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleDownload(version)}
                      disabled={downloadingId === version.id}
                      aria-label={`Download ${version.fileName}`}
                    >
                      {downloadingId === version.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Download
                    </Button>
                  </div>
                </div>

                {outgoingComparisons.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-border/70 pt-2.5">
                    <GitCommitHorizontal
                      className="h-3.5 w-3.5 shrink-0 text-text-secondary"
                      aria-hidden="true"
                    />
                    {outgoingComparisons.map((item) => (
                      <Link
                        key={item.id}
                        href={`/comparisons/${item.id}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-canvas px-2 py-1 text-xs font-medium text-text-primary transition-colors hover:border-sage hover:bg-sage-soft/50"
                      >
                        <span>
                          v{item.oldVersionNumber} → v{item.newVersionNumber}
                        </span>
                        <span className="text-text-secondary">
                          {item.changeCount} {item.changeCount === 1 ? "change" : "changes"}
                        </span>
                        <Badge
                          variant={
                            item.status === "COMPLETED"
                              ? "approved"
                              : item.status === "FAILED"
                                ? "error"
                                : "pending"
                          }
                          className="px-1.5 py-0 text-[10px]"
                        >
                          {item.status}
                        </Badge>
                        <ArrowRight className="h-3 w-3 text-sage-strong" aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
