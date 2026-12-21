"use client";

import type { AiDetectedChange, AiStatus, ComparisonDetail } from "@futeone/contracts";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileDiff,
  History,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ChangeDecisionActions } from "@/components/changes/change-decision-actions";
import { AnalysisProgressDialog } from "@/components/comparison/analysis-progress-dialog";
import { DetectedChangeCard } from "@/components/comparison/detected-change-card";
import { DiffViewer } from "@/components/comparison/diff-viewer";
import { ManualChangeForm } from "@/components/comparison/manual-change-form";
import { DocumentComparisonPreview } from "@/components/documents/document-comparison-preview";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { SuccessDialog } from "@/components/ui/success-dialog";
import { useAuth } from "@/features/auth/auth-provider";
import { ApiClientError, apiRequest } from "@/lib/api-client";

export default function ComparisonDetailPage() {
  const params = useParams<{ comparisonId: string }>();
  const comparisonId = params.comparisonId;
  const { can } = useAuth();

  const [comparison, setComparison] = useState<ComparisonDetail | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successDialog, setSuccessDialog] = useState<{
    open: boolean;
    variant: "approved" | "rejected";
    title: string;
    description: string;
  }>({ open: false, variant: "approved", title: "", description: "" });

  const loadComparison = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ComparisonDetail>(`/comparisons/${comparisonId}`);
      setComparison(data);
      if (data.status === "FAILED") {
        setShowManual(true);
      }
      apiRequest<AiStatus>("/ai/status")
        .then((status) => setAiStatus(status))
        .catch(() => setAiStatus(null));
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
        setShowManual(false);
        toast.success("Analysis completed and verified changes queued for review.");
      } else if (updated.status === "FAILED") {
        setShowManual(true);
        toast.error(updated.errorMessage ?? "Analysis failed. You can verify manually below.");
      }
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Retry failed. Please try again.";
      toast.error(message);
    } finally {
      setRetrying(false);
    }
  }

  async function handleManualSubmit(changes: AiDetectedChange[], summary?: string) {
    setSavingManual(true);
    try {
      const updated = await apiRequest<ComparisonDetail>(
        `/comparisons/${comparisonId}/manual-changes`,
        {
          method: "POST",
          body: { changes, summary },
        },
      );
      setComparison(updated);
      setShowManual(false);
      toast.success("Verified changes saved and queued for Reviewer approval.");
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Could not save manual changes. Check evidence quotes against the diff.";
      toast.error(message);
    } finally {
      setSavingManual(false);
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
  const canEdit = can("comparison:create");
  const canRetry = canEdit && comparison.status === "FAILED";
  const canManualVerify =
    canEdit && !comparison.changes.some((change) => change.reviewStatus !== "PENDING");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`Comparison · ${oldLabel} → ${newLabel}`}
        title="Revision analysis"
        description={
          comparison.summary ??
          "Deterministic diff paired with grounded AI analysis or manual verification."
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
            {canManualVerify ? (
              <Button variant="outline" size="sm" onClick={() => setShowManual((prev) => !prev)}>
                <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {showManual ? "Hide manual verification" : "Manual verify"}
              </Button>
            ) : null}
            {canRetry ? (
              <Button size="sm" onClick={() => void handleRetry()} disabled={retrying}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {retrying ? "Retrying..." : "Retry AI"}
              </Button>
            ) : null}
            <Button asChild variant="outline" size="sm">
              <Link href={`/projects/${comparison.projectId}`}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to project
              </Link>
            </Button>
          </>
        }
      />

      {aiStatus && !aiStatus.configured && comparison.status !== "FAILED" ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-clay/50 bg-clay-soft/60 px-4 py-3 text-xs text-clay-strong"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="leading-relaxed">
            AI analyzer is currently unavailable. Existing records remain safe and manual
            verification is ready whenever you need to log changes.
          </p>
        </div>
      ) : null}

      {comparison.status === "FAILED" ? (
        <ErrorState
          title="AI analysis did not complete"
          description={
            comparison.errorMessage ??
            "Uploaded documents are preserved. Retry AI analysis or use manual verification below."
          }
          action={
            canRetry ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleRetry()}
                  disabled={retrying}
                >
                  {retrying ? "Retrying..." : "Retry AI analysis"}
                </Button>
                <Button size="sm" onClick={() => setShowManual(true)}>
                  Open manual verification
                </Button>
              </div>
            ) : undefined
          }
        />
      ) : null}

      {canManualVerify && showManual ? (
        <ManualChangeForm
          diffLines={comparison.diffLines}
          submitting={savingManual}
          onSubmit={handleManualSubmit}
        />
      ) : null}

      <section aria-label="Detected changes" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-text-primary">
            Detected changes ({comparison.changes.length})
          </h2>
          {comparison.aiModel ? (
            <span className="text-xs text-text-secondary">
              Source: {comparison.aiModel} · Attempts: {comparison.attemptCount}
            </span>
          ) : null}
        </div>

        {comparison.changes.length === 0 ? (
          <EmptyState
            icon={FileDiff}
            title={
              comparison.status === "FAILED"
                ? "No changes saved yet"
                : "No changes visible for your role"
            }
            description={
              comparison.status === "FAILED"
                ? "Retry AI analysis or log verified changes manually above."
                : "Either both versions match or detected changes are awaiting Reviewer approval."
            }
          />
        ) : (
          <div className="flex max-h-[42rem] flex-col gap-4 overflow-y-auto pr-1">
            {comparison.changes.map((change) => (
              <DetectedChangeCard
                key={change.id}
                change={change}
                oldVersionLabel={oldLabel}
                newVersionLabel={newLabel}
                secondaryActions={
                  <Button asChild variant="outline" size="sm" className="h-8 bg-surface text-xs">
                    <Link href={`/changes/${change.id}`}>
                      <History className="h-3.5 w-3.5 text-text-secondary" aria-hidden="true" />
                      Details &amp; history
                    </Link>
                  </Button>
                }
                actionSlot={
                  <ChangeDecisionActions
                    changeId={change.id}
                    fieldLabel={change.field}
                    reviewStatus={change.reviewStatus}
                    onDecided={(updated) => {
                      const isApproved = updated.reviewStatus === "APPROVED";
                      setSuccessDialog({
                        open: true,
                        variant: isApproved ? "approved" : "rejected",
                        title: isApproved ? "Change approved" : "Change rejected",
                        description: isApproved
                          ? `"${updated.field}" is now published and affected teams have been notified.`
                          : `Your feedback on "${updated.field}" has been sent to the Designer.`,
                      });
                      setComparison((prev) =>
                        prev
                          ? {
                              ...prev,
                              changes: prev.changes.map((item) =>
                                item.id === updated.id
                                  ? { ...item, reviewStatus: updated.reviewStatus }
                                  : item,
                              ),
                            }
                          : prev,
                      );
                    }}
                  />
                }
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
            uploadedBy: {
              id: comparison.createdById,
              displayName: comparison.createdByName,
              email: "",
            },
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
            uploadedBy: {
              id: comparison.createdById,
              displayName: comparison.createdByName,
              email: "",
            },
            createdAt: comparison.createdAt,
            extractedText: comparison.newVersion.extractedText,
          }}
        />
      </section>
      <AnalysisProgressDialog open={retrying} versionLabel={`${oldLabel} → ${newLabel}`} />

      <SuccessDialog
        open={successDialog.open}
        variant={successDialog.variant}
        title={successDialog.title}
        description={successDialog.description}
        onOpenChange={(open) => setSuccessDialog((prev) => ({ ...prev, open }))}
      />
    </div>
  );
}
