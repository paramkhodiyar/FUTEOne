"use client";

import type { ChangeListItem, DocumentVersionDetail } from "@futeone/contracts";
import {
  Archive,
  CheckCircle2,
  FileDiff,
  History,
  MessageSquareWarning,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { UploadDropzone } from "@/components/documents/upload-dropzone";
import { PageHeader } from "@/components/layout/page-header";
import { ProjectPicker } from "@/components/projects/project-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { SuccessDialog } from "@/components/ui/success-dialog";
import { useAuth } from "@/features/auth/auth-provider";
import { ApiClientError, apiRequest, apiRequestWithMeta } from "@/lib/api-client";
import { cn } from "@/lib/utils";

type RevisionTab = "active" | "archive";

const TAB_OPTIONS: readonly { label: string; value: RevisionTab }[] = [
  { label: "Needs rework", value: "active" },
  { label: "Archive", value: "archive" },
];

export default function RevisionsPage() {
  const { can } = useAuth();
  const canReadPending = can("change:read_pending");
  const canUpload = can("document:upload");
  const canApprove = can("change:approve");

  const [tab, setTab] = useState<RevisionTab>("active");
  const [projectFilter, setProjectFilter] = useState("");
  const [projectFilterName, setProjectFilterName] = useState("");
  const [items, setItems] = useState<ChangeListItem[]>([]);
  const [activeCount, setActiveCount] = useState(0);
  const [archiveCount, setArchiveCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const [uploadTarget, setUploadTarget] = useState<ChangeListItem | null>(null);
  const [uploading, setUploading] = useState(false);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [successDialog, setSuccessDialog] = useState<{
    open: boolean;
    variant: "approved" | "rejected";
    title: string;
    description: string;
  }>({ open: false, variant: "approved", title: "", description: "" });

  const loadRevisions = useCallback(async () => {
    if (!canReadPending) {
      setLoading(false);
      return;
    }

    if (hasLoadedRef.current) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const baseQs = new URLSearchParams({ status: "REJECTED", limit: "100", offset: "0" });
      if (projectFilter) {
        baseQs.set("projectId", projectFilter);
      }

      const activeQs = new URLSearchParams(baseQs);
      activeQs.set("archived", "false");
      const archiveQs = new URLSearchParams(baseQs);
      archiveQs.set("archived", "true");

      const [activeRes, archiveRes] = await Promise.all([
        apiRequestWithMeta<ChangeListItem[]>(`/changes?${activeQs.toString()}`),
        apiRequestWithMeta<ChangeListItem[]>(`/changes?${archiveQs.toString()}`),
      ]);

      setActiveCount(activeRes.totalCount ?? activeRes.data.length);
      setArchiveCount(archiveRes.totalCount ?? archiveRes.data.length);
      setItems(tab === "active" ? activeRes.data : archiveRes.data);
      hasLoadedRef.current = true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load rejected revisions.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canReadPending, projectFilter, tab]);

  useEffect(() => {
    void loadRevisions();
  }, [loadRevisions]);

  async function handleUploadCorrection(file: File) {
    if (!uploadTarget) {
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const uploaded = await apiRequest<DocumentVersionDetail>(
        `/projects/${uploadTarget.projectId}/versions`,
        {
          method: "POST",
          body: formData,
        },
      );

      await apiRequest(`/changes/${uploadTarget.id}/resolve`, {
        method: "POST",
        body: { versionId: uploaded.id },
      });

      const targetField = uploadTarget.field;
      setUploadTarget(null);
      setSuccessDialog({
        open: true,
        variant: "approved",
        title: "Corrected version uploaded",
        description: `Uploaded ${uploaded.fileName} as v${uploaded.versionNumber} for "${targetField}". It is now awaiting Reviewer approval to close.`,
      });
      await loadRevisions();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not upload revision.");
    } finally {
      setUploading(false);
    }
  }

  async function handleApproveAndClose(change: ChangeListItem) {
    setClosingId(change.id);
    try {
      await apiRequest(`/changes/${change.id}/close`, {
        method: "POST",
        body: {
          comment: change.resolvedByVersionNumber
            ? `Approved rework in v${change.resolvedByVersionNumber} and archived.`
            : "Issue resolved and moved to archive.",
        },
      });

      setSuccessDialog({
        open: true,
        variant: "approved",
        title: "Revision closed & archived",
        description: `"${change.field}" has been moved out of the active queue into Archive.`,
      });
      await loadRevisions();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not close revision.");
    } finally {
      setClosingId(null);
    }
  }

  if (!canReadPending) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Revisions"
          title="Rework & archive"
          description="Only Designers and Reviewers can access rejected revision rework."
        />
        <EmptyState
          icon={ShieldAlert}
          title="Restricted workspace"
          description="Approved updates relevant to your department are available in Changes."
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/changes">View approved changes</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rejected items"
        title="Revisions"
        description={
          canUpload
            ? "Address Reviewer feedback and upload corrected brief versions. Approved fixes move automatically to Archive."
            : "Track rejected feedback, review uploaded rework versions, and close resolved items into Archive."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ProjectPicker
              value={projectFilter}
              selectedLabel={projectFilterName}
              onChange={(nextId, project) => {
                setProjectFilter(nextId);
                setProjectFilterName(project?.name ?? "");
              }}
              title="Filter revisions by project"
              description="Search or browse your organisation's projects."
            />
            <SegmentedTabs
              ariaLabel="Filter revision status"
              options={TAB_OPTIONS}
              value={tab}
              onChange={setTab}
            />
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={activeCount > 0 ? "pending" : "neutral"}>
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          {activeCount} open {activeCount === 1 ? "item" : "items"}
        </Badge>
        <Badge variant="neutral">
          <Archive className="h-3 w-3" aria-hidden="true" />
          {archiveCount} archived
        </Badge>
      </div>

      {loading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : error ? (
        <ErrorState
          title="Unable to load revisions"
          description={error}
          action={
            <Button size="md" onClick={() => void loadRevisions()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={tab === "active" ? CheckCircle2 : Archive}
          title={tab === "active" ? "All caught up" : "No archived revisions yet"}
          description={
            tab === "active"
              ? "There are no open rejected changes needing rework right now."
              : "Once a Reviewer approves and closes a rejected revision, it moves here for reference."
          }
        />
      ) : (
        <section
          key={tab}
          aria-busy={refreshing}
          className={cn(
            "flex flex-col gap-4 transition-opacity duration-200",
            refreshing ? "opacity-50" : "animate-futeone-page-enter",
          )}
        >
          {items.map((item) => {
            const isArchived = Boolean(item.closedAt);
            const hasRework = Boolean(item.resolvedByVersionId);

            return (
              <Card
                key={item.id}
                className={cn(
                  "min-w-0 transition-all",
                  isArchived
                    ? "border-dashed border-border bg-surface-subtle/50 opacity-75 hover:opacity-95"
                    : "border-error/30 bg-surface",
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-text-secondary">
                        <strong className="font-medium text-text-primary">
                          {item.projectName}
                        </strong>{" "}
                        · v{item.oldVersionNumber} → v{item.newVersionNumber}
                      </p>
                      <CardTitle className="mt-0.5 text-base">{item.field}</CardTitle>
                      <CardDescription className="mt-1">
                        {item.oldValue ?? "Not present"} →{" "}
                        <span className="font-medium text-text-primary">
                          {item.newValue ?? "Removed"}
                        </span>
                      </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {isArchived ? (
                        <Badge variant="neutral">
                          <Archive className="h-3 w-3" aria-hidden="true" />
                          Closed · Archived
                        </Badge>
                      ) : hasRework ? (
                        <Badge variant="pending">
                          <Upload className="h-3 w-3" aria-hidden="true" />
                          Fix uploaded · v{item.resolvedByVersionNumber}
                        </Badge>
                      ) : (
                        <Badge variant="error">
                          <MessageSquareWarning className="h-3 w-3" aria-hidden="true" />
                          Needs rework
                        </Badge>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 pt-0">
                  {item.latestDecision?.comment ? (
                    <div
                      className={cn(
                        "rounded-md border px-3.5 py-2.5 text-xs leading-relaxed",
                        isArchived
                          ? "border-border bg-surface/70 text-text-secondary"
                          : "border-error/30 bg-error-soft text-error",
                      )}
                    >
                      <strong className="font-semibold">
                        {item.latestDecision.decision === "REJECTED"
                          ? `Rejected by ${item.latestDecision.reviewerName}: `
                          : `${item.latestDecision.reviewerName}: `}
                      </strong>
                      {item.latestDecision.comment}
                    </div>
                  ) : null}

                  {isArchived && item.closedAt ? (
                    <p className="text-xs text-text-secondary">
                      Archived on {new Date(item.closedAt).toLocaleString()}
                      {item.resolvedByVersionNumber
                        ? ` · Resolved in v${item.resolvedByVersionNumber}`
                        : ""}
                    </p>
                  ) : null}
                </CardContent>

                <CardFooter className="flex-wrap justify-between gap-2 border-t border-border bg-canvas/40 pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button asChild variant="outline" size="sm" className="h-8 bg-surface text-xs">
                      <Link href={`/comparisons/${item.comparisonId}`}>
                        <FileDiff className="h-3.5 w-3.5 text-sage-strong" aria-hidden="true" />
                        Source comparison
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-8 bg-surface text-xs">
                      <Link href={`/changes/${item.id}`}>
                        <History className="h-3.5 w-3.5 text-text-secondary" aria-hidden="true" />
                        Details &amp; history
                      </Link>
                    </Button>
                  </div>

                  {!isArchived ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {canUpload ? (
                        <Button
                          size="sm"
                          variant={hasRework ? "outline" : "default"}
                          onClick={() => setUploadTarget(item)}
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          {hasRework ? "Upload newer fix" : "Upload corrected version"}
                        </Button>
                      ) : null}
                      {canApprove ? (
                        <Button
                          size="sm"
                          disabled={closingId === item.id}
                          onClick={() => void handleApproveAndClose(item)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {closingId === item.id
                            ? "Closing..."
                            : hasRework
                              ? `Approve v${item.resolvedByVersionNumber} & close`
                              : "Close & archive"}
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </CardFooter>
              </Card>
            );
          })}
        </section>
      )}

      <Dialog
        open={Boolean(uploadTarget)}
        onOpenChange={(open) => {
          if (!open && !uploading) {
            setUploadTarget(null);
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Upload corrected brief</DialogTitle>
            <DialogDescription>
              {uploadTarget
                ? `Fix "${uploadTarget.field}" in ${uploadTarget.projectName}. Uploading creates a new immutable version and links it for Reviewer approval.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {uploadTarget ? (
            <UploadDropzone
              onUpload={handleUploadCorrection}
              uploading={uploading}
              latestVersionNumber={uploadTarget.newVersionNumber}
            />
          ) : null}
        </DialogContent>
      </Dialog>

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
