"use client";

import type { ChangeListItem, ChangeQueue, ChangeSort } from "@futeone/contracts";
import {
  CheckCircle2,
  CheckSquare,
  FileDiff,
  History,
  RefreshCw,
  ShieldAlert,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ChangeDecisionActions } from "@/components/changes/change-decision-actions";
import { PriorityBadge } from "@/components/changes/priority-badge";
import { DetectedChangeCard } from "@/components/comparison/detected-change-card";
import { PageHeader } from "@/components/layout/page-header";
import { ProjectPicker } from "@/components/projects/project-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { SuccessDialog } from "@/components/ui/success-dialog";
import { useAuth } from "@/features/auth/auth-provider";
import { ApiClientError, apiRequest, apiRequestWithMeta } from "@/lib/api-client";

const PAGE_SIZE = 6;

export default function ApprovalsPage() {
  const { can } = useAuth();
  const [queue, setQueue] = useState<ChangeQueue>("new");
  const [changes, setChanges] = useState<ChangeListItem[]>([]);
  const [newCount, setNewCount] = useState(0);
  const [reapprovalCount, setReapprovalCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [selectedProjectName, setSelectedProjectName] = useState<string>("");
  const [sortBy, setSortBy] = useState<ChangeSort>("newest");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successDialog, setSuccessDialog] = useState<{
    open: boolean;
    variant: "approved" | "rejected";
    title: string;
    description: string;
  }>({ open: false, variant: "approved", title: "", description: "" });

  const canApprove = can("change:approve");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadQueue = useCallback(async () => {
    if (!canApprove) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const activeQs = new URLSearchParams({
        queue,
        sort: sortBy,
        limit: String(PAGE_SIZE),
        offset: String((page - 1) * PAGE_SIZE),
      });
      const newCountQs = new URLSearchParams({ queue: "new", limit: "1", offset: "0" });
      const reapprovalCountQs = new URLSearchParams({
        queue: "reapproval",
        limit: "1",
        offset: "0",
      });

      if (selectedProjectId) {
        activeQs.set("projectId", selectedProjectId);
        newCountQs.set("projectId", selectedProjectId);
        reapprovalCountQs.set("projectId", selectedProjectId);
      }
      if (debouncedSearch) {
        activeQs.set("q", debouncedSearch);
        newCountQs.set("q", debouncedSearch);
        reapprovalCountQs.set("q", debouncedSearch);
      }

      const [activeRes, newRes, reapprovalRes] = await Promise.all([
        apiRequestWithMeta<ChangeListItem[]>(`/changes?${activeQs.toString()}`),
        apiRequestWithMeta<ChangeListItem[]>(`/changes?${newCountQs.toString()}`),
        apiRequestWithMeta<ChangeListItem[]>(`/changes?${reapprovalCountQs.toString()}`),
      ]);

      setChanges(activeRes.data);
      setTotalCount(activeRes.totalCount ?? activeRes.data.length);
      setNewCount(newRes.totalCount ?? newRes.data.length);
      setReapprovalCount(reapprovalRes.totalCount ?? reapprovalRes.data.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load approval queue.");
    } finally {
      setLoading(false);
    }
  }, [canApprove, queue, selectedProjectId, sortBy, debouncedSearch, page]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  function handleQueueChange(nextQueue: ChangeQueue) {
    setQueue(nextQueue);
    setPage(1);
    setSortBy(nextQueue === "reapproval" ? "priority" : "newest");
  }

  async function handleApproveRework(change: ChangeListItem) {
    setClosingId(change.id);
    try {
      await apiRequest(`/changes/${change.id}/close`, {
        method: "POST",
        body: {
          comment: change.resolvedByVersionNumber
            ? `Approved rework in v${change.resolvedByVersionNumber} and archived.`
            : "Rework approved and archived.",
        },
      });
      setSuccessDialog({
        open: true,
        variant: "approved",
        title: "Rework approved & archived",
        description: `"${change.field}" is now closed and moved to the Revisions archive.`,
      });
      await loadQueue();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not approve rework.");
    } finally {
      setClosingId(null);
    }
  }

  if (!canApprove) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Approvals"
          title="Reviewer queue"
          description="Only authorised Reviewers can approve or reject detected changes."
        />
        <EmptyState
          icon={ShieldAlert}
          title="Reviewer access required"
          description="Your role cannot approve or reject changes. View approved updates in the Changes feed."
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/changes">View changes</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Review queue"
        title="Approvals"
        description={
          queue === "reapproval"
            ? "Corrected versions submitted by Designers, ordered by Priority (1 = highest) and earliest submitted."
            : "Inspect source evidence and approve or reject newly detected changes."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search changes..."
              ariaLabel="Search approvals"
              className="w-full sm:w-52"
            />
            <ProjectPicker
              value={selectedProjectId}
              selectedLabel={selectedProjectName}
              onChange={(nextId, project) => {
                setSelectedProjectId(nextId);
                setSelectedProjectName(project?.name ?? "");
                setPage(1);
              }}
              title="Filter approvals by project"
              description="Search or page through your organisation's projects."
            />
            <Select
              aria-label="Sort approvals"
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value as ChangeSort);
                setPage(1);
              }}
              className="w-48"
            >
              <option value="priority">Priority (1 → 3, earliest)</option>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="updated">Recently updated</option>
              <option value="title_asc">Name (A → Z)</option>
              <option value="title_desc">Name (Z → A)</option>
              <option value="project_asc">Project (A → Z)</option>
            </Select>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedTabs
          ariaLabel="Choose approval queue"
          value={queue}
          onChange={handleQueueChange}
          options={[
            { label: `New approvals (${newCount})`, value: "new" },
            { label: `Reapprovals (${reapprovalCount})`, value: "reapproval" },
          ]}
        />
        <Badge variant="pending">
          {totalCount} {queue === "reapproval" ? "awaiting reapproval" : "pending"}
        </Badge>
      </div>

      {loading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : error ? (
        <ErrorState
          title="Unable to load review queue"
          description={error}
          action={
            <Button size="md" onClick={() => void loadQueue()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          }
        />
      ) : changes.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title={
            debouncedSearch
              ? "No matching items"
              : queue === "reapproval"
                ? "No reapprovals waiting"
                : "No pending changes"
          }
          description={
            debouncedSearch
              ? `No items match "${debouncedSearch}".`
              : queue === "reapproval"
                ? "When Designers upload corrected versions from Revisions, they will appear here sorted by priority."
                : "All newly detected changes for the selected filter have been reviewed."
          }
          action={
            debouncedSearch ? (
              <Button size="sm" variant="outline" onClick={() => setSearch("")}>
                Clear search
              </Button>
            ) : (
              <Button asChild size="sm" variant="outline">
                <Link href="/changes">Open change feed</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <div key={queue} className="animate-futeone-page-enter flex flex-col gap-5">
            {changes.map((change) => (
              <div key={change.id} className="flex flex-col gap-2">
                {queue === "reapproval" && change.designerNote ? (
                  <div className="flex items-start gap-2 rounded-lg border border-sage/40 bg-sage-soft/55 px-3.5 py-2 text-xs text-sage-strong">
                    <Upload className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      <strong>Designer fix in v{change.resolvedByVersionNumber}:</strong>{" "}
                      {change.designerNote}
                    </span>
                  </div>
                ) : null}

                <DetectedChangeCard
                  change={change}
                  oldVersionLabel={`v${change.oldVersionNumber}`}
                  newVersionLabel={`v${change.newVersionNumber}`}
                  eyebrow={
                    <>
                      <span className="font-medium text-text-primary">{change.projectName}</span>
                      <span>·</span>
                      <span>
                        v{change.oldVersionNumber} → v{change.newVersionNumber}
                      </span>
                      {queue === "reapproval" ? (
                        <>
                          <span>·</span>
                          <PriorityBadge priority={change.priority} />
                          {change.resolvedByVersionNumber ? (
                            <Badge variant="approved">
                              Fix in v{change.resolvedByVersionNumber}
                            </Badge>
                          ) : null}
                        </>
                      ) : null}
                    </>
                  }
                  secondaryActions={
                    <>
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-8 bg-surface text-xs"
                      >
                        <Link href={`/comparisons/${change.comparisonId}`}>
                          <FileDiff className="h-3.5 w-3.5 text-sage-strong" aria-hidden="true" />
                          Source comparison
                        </Link>
                      </Button>
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-8 bg-surface text-xs"
                      >
                        <Link href={`/changes/${change.id}`}>
                          <History className="h-3.5 w-3.5 text-text-secondary" aria-hidden="true" />
                          Details &amp; history
                        </Link>
                      </Button>
                    </>
                  }
                  actionSlot={
                    queue === "reapproval" ? (
                      <Button
                        size="sm"
                        disabled={closingId === change.id}
                        onClick={() => void handleApproveRework(change)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {closingId === change.id
                          ? "Approving..."
                          : `Approve v${change.resolvedByVersionNumber} & archive`}
                      </Button>
                    ) : (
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
                          void loadQueue();
                        }}
                      />
                    )
                  }
                />
              </div>
            ))}
          </div>

          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            totalItems={totalCount}
            onPageChange={setPage}
          />
        </>
      )}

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
