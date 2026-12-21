"use client";

import type { ChangeListItem, ChangeSort } from "@futeone/contracts";
import { CheckSquare, FileDiff, History, RefreshCw, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChangeDecisionActions } from "@/components/changes/change-decision-actions";
import { DetectedChangeCard } from "@/components/comparison/detected-change-card";
import { PageHeader } from "@/components/layout/page-header";
import { ProjectPicker } from "@/components/projects/project-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { SuccessDialog } from "@/components/ui/success-dialog";
import { useAuth } from "@/features/auth/auth-provider";
import { apiRequestWithMeta } from "@/lib/api-client";

const PAGE_SIZE = 6;

export default function ApprovalsPage() {
  const { can } = useAuth();
  const [changes, setChanges] = useState<ChangeListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [selectedProjectName, setSelectedProjectName] = useState<string>("");
  const [sortBy, setSortBy] = useState<ChangeSort>("newest");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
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
      const qs = new URLSearchParams({
        status: "PENDING",
        sort: sortBy,
        limit: String(PAGE_SIZE),
        offset: String((page - 1) * PAGE_SIZE),
      });
      if (selectedProjectId) {
        qs.set("projectId", selectedProjectId);
      }
      if (debouncedSearch) {
        qs.set("q", debouncedSearch);
      }

      const pendingResult = await apiRequestWithMeta<ChangeListItem[]>(`/changes?${qs.toString()}`);
      setChanges(pendingResult.data);
      setTotalCount(pendingResult.totalCount ?? pendingResult.data.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load pending approvals.");
    } finally {
      setLoading(false);
    }
  }, [canApprove, selectedProjectId, sortBy, debouncedSearch, page]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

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
        description="Inspect source evidence and approve or reject pending changes."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search changes..."
              ariaLabel="Search pending approvals"
              className="w-full sm:w-56"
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
              aria-label="Sort pending approvals"
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value as ChangeSort);
                setPage(1);
              }}
              className="w-44"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="updated">Recently updated</option>
              <option value="title_asc">Name (A → Z)</option>
              <option value="title_desc">Name (Z → A)</option>
              <option value="project_asc">Project (A → Z)</option>
            </Select>
            <Badge variant="pending">{totalCount} pending</Badge>
          </div>
        }
      />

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
          title={debouncedSearch ? "No matching pending changes" : "No pending changes"}
          description={
            debouncedSearch
              ? `No pending changes match "${debouncedSearch}".`
              : "All detected changes for the selected filter have been reviewed."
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
          <div className="flex flex-col gap-5">
            {changes.map((change) => (
              <DetectedChangeCard
                key={change.id}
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
                  </>
                }
                secondaryActions={
                  <>
                    <Button asChild variant="outline" size="sm" className="h-8 bg-surface text-xs">
                      <Link href={`/comparisons/${change.comparisonId}`}>
                        <FileDiff className="h-3.5 w-3.5 text-sage-strong" aria-hidden="true" />
                        Source comparison
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-8 bg-surface text-xs">
                      <Link href={`/changes/${change.id}`}>
                        <History className="h-3.5 w-3.5 text-text-secondary" aria-hidden="true" />
                        Details &amp; history
                      </Link>
                    </Button>
                  </>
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
                      setChanges((prev) => prev.filter((item) => item.id !== updated.id));
                      setTotalCount((prev) => Math.max(0, prev - 1));
                    }}
                  />
                }
              />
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
