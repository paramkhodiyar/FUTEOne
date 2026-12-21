"use client";

import type { ComparisonDetail } from "@briefline/contracts";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileDiff,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { DetectedChangeCard } from "@/components/comparison/detected-change-card";
import { DiffViewer } from "@/components/comparison/diff-viewer";
import { DocumentComparisonPreview } from "@/components/documents/document-comparison-preview";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { useAuth } from "@/features/auth/auth-provider";
import { ApiClientError, apiRequest } from "@/lib/api-client";

export default function ComparisonDetailPage() {
  const params = useParams<{ comparisonId: string }>();
  const comparisonId = params.comparisonId;
  const { can } = useAuth();

  const [comparison, setComparison] = useState<ComparisonDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadComparison = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ComparisonDetail>(`/comparisons/${comparisonId}`);
      setComparison(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load comparison.");
    } finally {
      setLoading(false);
    }
  }, [comparisonId]);

  useEffect(() => {
    void loadComparison();
  }, [loadComparison]);

  async function handleRetry() {
    setRetrying(true);
    try {
      const updated = await apiRequest<ComparisonDetail>(`/comparisons/${comparisonId}/retry`, {
        method: "POST",
      });
      setComparison(updated);
      if (updated.status === "COMPLETED") {
        toast.success("AI comparison completed and changes queued for review.");
      } else if (updated.status === "FAILED") {
        toast.error(updated.errorMessage ?? "Comparison failed again. Documents remain safe.");
      }
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Retry failed. Please try again.";
      toast.error(message);
    } finally {
      setRetrying(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !comparison) {
    return (
      <div className="flex flex-col gap-4">
        <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
          <Link href="/projects">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to projects
          </Link>
        </Button>
        <ErrorState
          title="Comparison unavailable"
          description={error ?? "Comparison could not be found."}
          action={
            <Button variant="secondary" size="sm" onClick={() => void loadComparison()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const oldLabel = `v${comparison.oldVersionNumber}`;
  const newLabel = `v${comparison.newVersionNumber}`;
  const canRetry = can("comparison:create") && comparison.status === "FAILED";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
          <Link href={`/projects/${comparison.projectId}`}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to project
          </Link>
        </Button>
        <PageHeader
          eyebrow={`Comparison · ${oldLabel} → ${newLabel}`}
          title="Revision analysis"
          description={
            comparison.summary ??
            "Deterministic diff paired with server-side AI semantic analysis. Suggestions always require human approval."
          }
          className="mb-0"
          actions={
            <>
              <Badge
                variant={
                  comparison.status === "COMPLETED"
                    ? "approved"
                    : comparison.status === "FAILED"
                      ? "error"
                      : "pending"
                }
              >
                {comparison.status === "COMPLETED" ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : comparison.status === "FAILED" ? (
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {comparison.status}
              </Badge>
              {canRetry ? (
                <Button size="sm" onClick={() => void handleRetry()} disabled={retrying}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  {retrying ? "Retrying..." : "Retry analysis"}
                </Button>
              ) : null}
            </>
          }
        />
      </div>

      {comparison.status === "FAILED" ? (
        <ErrorState
          title="AI analysis did not complete"
          description={
            comparison.errorMessage ??
            "Both uploaded document versions are safely preserved. You can retry the comparison."
          }
          action={
            canRetry ? (
              <Button variant="secondary" size="sm" onClick={() => void handleRetry()} disabled={retrying}>
                {retrying ? "Retrying..." : "Retry AI analysis"}
              </Button>
            ) : undefined
          }
        />
      ) : null}

      <section aria-label="Detected changes" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-text-primary">
            Detected changes ({comparison.changes.length})
          </h2>
          {comparison.aiModel ? (
            <span className="text-xs text-text-secondary">
              Model: {comparison.aiModel} · Attempts: {comparison.attemptCount}
            </span>
          ) : null}
        </div>

        {comparison.changes.length === 0 ? (
          <EmptyState
            icon={FileDiff}
            title={
              comparison.status === "FAILED"
                ? "No changes saved while analysis failed"
                : "No changes visible for your role"
            }
            description={
              comparison.status === "FAILED"
                ? "Use Retry analysis once AI connectivity or configuration is available."
                : "Either both versions match or detected changes are awaiting Reviewer approval."
            }
          />
        ) : (
          <div className="flex flex-col gap-4">
            {comparison.changes.map((change) => (
              <DetectedChangeCard
                key={change.id}
                change={change}
                oldVersionLabel={oldLabel}
                newVersionLabel={newLabel}
              />
            ))}
          </div>
        )}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Deterministic line diff</CardTitle>
          <CardDescription>
            Exact textual differences between {comparison.oldVersion.fileName} ({oldLabel}) and{" "}
            {comparison.newVersion.fileName} ({newLabel}).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DiffViewer lines={comparison.diffLines} oldLabel={oldLabel} newLabel={newLabel} />
        </CardContent>
      </Card>

      <section aria-label="Source documents" className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-text-primary">Source document preview</h2>
        <DocumentComparisonPreview
          oldVersion={{
            id: comparison.oldVersion.id,
            projectId: comparison.projectId,
            versionNumber: comparison.oldVersion.versionNumber,
            fileName: comparison.oldVersion.fileName,
            mimeType: "text/plain",
            sizeBytes: comparison.oldVersion.extractedText.length,
            sha256: "",
            textLength: comparison.oldVersion.extractedText.length,
            uploadedBy: { id: comparison.createdById, displayName: comparison.createdByName, email: "" },
            createdAt: comparison.createdAt,
            extractedText: comparison.oldVersion.extractedText,
          }}
          newVersion={{
            id: comparison.newVersion.id,
            projectId: comparison.projectId,
            versionNumber: comparison.newVersion.versionNumber,
            fileName: comparison.newVersion.fileName,
            mimeType: "text/plain",
            sizeBytes: comparison.newVersion.extractedText.length,
            sha256: "",
            textLength: comparison.newVersion.extractedText.length,
            uploadedBy: { id: comparison.createdById, displayName: comparison.createdByName, email: "" },
            createdAt: comparison.createdAt,
            extractedText: comparison.newVersion.extractedText,
          }}
        />
      </section>
    </div>
  );
}
