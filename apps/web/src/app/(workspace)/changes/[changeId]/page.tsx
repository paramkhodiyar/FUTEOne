"use client";

import type { ChangeDetail, DocumentVersionDetail } from "@futeone/contracts";
import { Archive, ArrowLeft, CheckCircle2, Flag, History, Upload, XCircle } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ChangeDecisionActions } from "@/components/changes/change-decision-actions";
import { PriorityBadge } from "@/components/changes/priority-badge";
import { PrioritySelector } from "@/components/changes/priority-selector";
import { DetectedChangeCard } from "@/components/comparison/detected-change-card";
import { UploadDropzone } from "@/components/documents/upload-dropzone";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/state-feedback";
import { SuccessDialog } from "@/components/ui/success-dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/features/auth/auth-provider";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const PRIORITY_OPTIONS = [
  { value: 1, label: "P1 · Highest", hint: "Top of Reapprovals queue" },
  { value: 2, label: "P2 · Medium", hint: "Standard follow-up" },
  { value: 3, label: "P3 · Standard", hint: "Low urgency" },
] as const;

export default function ChangeDetailPage() {
  const params = useParams<{ changeId: string }>();
  const changeId = params.changeId;
  const { can } = useAuth();
  const canUpload = can("document:upload");
  const canApprove = can("change:approve");

  const [detail, setDetail] = useState<ChangeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [priority, setPriority] = useState<number>(2);
  const [reworkNote, setReworkNote] = useState("");
  const [uploading, setUploading] = useState(false);
  const [closing, setClosing] = useState(false);
  const [successDialog, setSuccessDialog] = useState<{
    open: boolean;
    variant: "approved" | "rejected";
    title: string;
    description: string;
  }>({ open: false, variant: "approved", title: "", description: "" });

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ChangeDetail>(`/changes/${changeId}`);
      setDetail(data);
      setPriority(
        data.priority === 1 || data.priority === 2 || data.priority === 3 ? data.priority : 2,
      );
      setReworkNote(data.designerNote ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load change details.");
    } finally {
      setLoading(false);
    }
  }, [changeId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleUploadRework(file: File) {
    if (!detail) {
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const uploaded = await apiRequest<DocumentVersionDetail>(
        `/projects/${detail.projectId}/versions`,
        {
          method: "POST",
          body: formData,
        },
      );

      const updated = await apiRequest<ChangeDetail>(`/changes/${detail.id}/resolve`, {
        method: "POST",
        body: {
          versionId: uploaded.id,
          priority,
          note: reworkNote.trim() || undefined,
        },
      });
      setDetail(updated);
      setSuccessDialog({
        open: true,
        variant: "approved",
        title: "Submitted for reapproval",
        description: `Uploaded ${uploaded.fileName} as v${uploaded.versionNumber} at Priority ${priority}. It is now in the Reviewer's Reapprovals queue.`,
      });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not upload revision.");
    } finally {
      setUploading(false);
    }
  }

  async function handleApproveAndClose() {
    if (!detail) {
      return;
    }
    setClosing(true);
    try {
      const updated = await apiRequest<ChangeDetail>(`/changes/${detail.id}/close`, {
        method: "POST",
        body: {
          comment: detail.resolvedByVersionNumber
            ? `Approved rework in v${detail.resolvedByVersionNumber} and archived.`
            : "Issue verified and moved to archive.",
        },
      });
      setDetail(updated);
      setSuccessDialog({
        open: true,
        variant: "approved",
        title: "Revision closed & archived",
        description: `"${updated.field}" has been archived and cleared from active queues.`,
      });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not close revision.");
    } finally {
      setClosing(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="flex flex-col gap-4">
        <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
          <Link href="/changes">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to changes
          </Link>
        </Button>
        <ErrorState
          title="Change unavailable"
          description={error ?? "This change could not be found."}
          action={
            <Button variant="secondary" size="sm" onClick={() => void loadDetail()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const isOpenRejected = detail.reviewStatus === "REJECTED" && !detail.closedAt;
  const isArchived = Boolean(detail.closedAt);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`${detail.projectName} · v${detail.oldVersionNumber} → v${detail.newVersionNumber}`}
        title={detail.field}
        description={`Source files: ${detail.oldFileName} → ${detail.newFileName}`}
        className="mb-0"
        actions={
          <>
            {detail.reviewStatus === "PENDING" || detail.resolvedByVersionNumber ? (
              <PriorityBadge priority={detail.priority} />
            ) : null}
            {detail.reviewStatus === "PENDING" && !detail.closedAt && canUpload ? (
              <PrioritySelector
                changeId={detail.id}
                value={detail.priority}
                onUpdated={(updated) => {
                  setDetail(updated);
                  setPriority(updated.priority);
                }}
              />
            ) : null}
            {isArchived ? (
              <Badge variant="neutral">
                <Archive className="h-3 w-3" aria-hidden="true" />
                Closed · Archived
              </Badge>
            ) : null}
            <Button asChild variant="outline" size="sm">
              <Link href={`/comparisons/${detail.comparisonId}`}>Inspect comparison</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={detail.reviewStatus === "REJECTED" ? "/revisions" : "/changes"}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {detail.reviewStatus === "REJECTED" ? "Back to revisions" : "Back to changes"}
              </Link>
            </Button>
          </>
        }
      />

      <DetectedChangeCard
        change={detail}
        oldVersionLabel={`v${detail.oldVersionNumber}`}
        newVersionLabel={`v${detail.newVersionNumber}`}
        actionSlot={
          isOpenRejected && canApprove ? (
            <Button size="sm" disabled={closing} onClick={() => void handleApproveAndClose()}>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {closing
                ? "Closing..."
                : detail.resolvedByVersionNumber
                  ? `Approve v${detail.resolvedByVersionNumber} & close`
                  : "Close & archive"}
            </Button>
          ) : (
            <ChangeDecisionActions
              changeId={detail.id}
              fieldLabel={detail.field}
              reviewStatus={detail.reviewStatus}
              onDecided={(updated) => {
                setDetail(updated);
                const isApproved = updated.reviewStatus === "APPROVED";
                setSuccessDialog({
                  open: true,
                  variant: isApproved ? "approved" : "rejected",
                  title: isApproved ? "Change approved" : "Change rejected",
                  description: isApproved
                    ? `"${updated.field}" is now published and affected teams have been notified.`
                    : `Your feedback on "${updated.field}" has been sent to the Designer.`,
                });
              }}
            />
          )
        }
      />

      {detail.resolvedByVersionNumber ? (
        <Card className="border-sage/40 bg-sage-soft/35">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Upload className="h-4 w-4 text-sage-strong" aria-hidden="true" />
                Corrected revision submitted: v{detail.resolvedByVersionNumber}
              </CardTitle>
              <PriorityBadge priority={detail.priority} />
            </div>
            {detail.resolvedAt ? (
              <CardDescription>
                Submitted {new Date(detail.resolvedAt).toLocaleString()}
                {detail.closedAt
                  ? ` · Closed & archived ${new Date(detail.closedAt).toLocaleString()}`
                  : " · Waiting in Reviewer's Reapprovals queue"}
              </CardDescription>
            ) : null}
          </CardHeader>
          {detail.designerNote ? (
            <CardContent className="pt-0 text-sm text-text-primary">
              {detail.designerNote}
            </CardContent>
          ) : null}
        </Card>
      ) : null}

      {isOpenRejected && canUpload ? (
        <Card className="border-clay/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Flag className="h-4 w-4 text-clay-strong" aria-hidden="true" />
              {detail.resolvedByVersionId
                ? "Upload an updated revision for reapproval"
                : "Submit corrected version for reapproval"}
            </CardTitle>
            <CardDescription>
              Review the feedback above, choose a priority (1 = highest urgency), optionally explain
              what changed, then upload the corrected brief.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="space-y-2">
              <Label>Reapproval priority</Label>
              <div className="grid gap-2 sm:grid-cols-3">
                {PRIORITY_OPTIONS.map((opt) => {
                  const selected = priority === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPriority(opt.value)}
                      className={cn(
                        "flex flex-col items-start rounded-lg border px-3.5 py-2.5 text-left transition-all",
                        selected
                          ? opt.value === 1
                            ? "border-error bg-error-soft text-error ring-1 ring-error/40"
                            : opt.value === 2
                              ? "border-clay-strong bg-clay-soft text-clay-strong ring-1 ring-clay/60"
                              : "border-sage-strong bg-sage-soft text-sage-strong ring-1 ring-sage/60"
                          : "border-border bg-surface text-text-primary hover:border-sage",
                      )}
                    >
                      <span className="text-sm font-semibold">{opt.label}</span>
                      <span className="text-xs opacity-80">{opt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rework-note">What did you change? (optional)</Label>
              <Textarea
                id="rework-note"
                value={reworkNote}
                onChange={(event) => setReworkNote(event.target.value)}
                placeholder="e.g., Reverted rooftop lounge hours back to 10 PM per municipal permit."
                rows={3}
                maxLength={1000}
              />
            </div>

            <UploadDropzone
              onUpload={handleUploadRework}
              uploading={uploading}
              latestVersionNumber={detail.resolvedByVersionNumber ?? detail.newVersionNumber}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-text-secondary" aria-hidden="true" />
            <CardTitle>Decision history</CardTitle>
          </div>
          <CardDescription>
            Append-only audit record of Reviewer decisions on this change.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {detail.decisions.length === 0 ? (
            <p className="text-sm text-text-secondary">
              No Reviewer decision recorded yet. This change remains pending.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {detail.decisions.map((decision) => (
                <li key={decision.id} className="flex flex-col gap-2 bg-surface px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={decision.decision === "APPROVED" ? "approved" : "error"}>
                        {decision.decision === "APPROVED" ? (
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-3 w-3" aria-hidden="true" />
                        )}
                        {decision.decision}
                      </Badge>
                      <span className="font-medium text-text-primary">{decision.reviewerName}</span>
                    </div>
                    <span className="text-xs text-text-secondary">
                      {new Date(decision.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {decision.comment ? (
                    <p className="rounded-md bg-canvas px-3 py-2 text-xs text-text-primary">
                      {decision.comment}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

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
