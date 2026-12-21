"use client";

import type { ChangeListItem, ProjectSummary, ReviewStatus } from "@futeone/contracts";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  FileDiff,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { useAuth } from "@/features/auth/auth-provider";
import { ApiClientError, apiRequest, apiRequestWithMeta, downloadApiFile } from "@/lib/api-client";

const PAGE_SIZE = 8;

const STATUS_OPTIONS: readonly { label: string; value: "" | ReviewStatus }[] = [
  { label: "All", value: "" },
  { label: "Approved", value: "APPROVED" },
  { label: "Pending", value: "PENDING" },
  { label: "Rejected", value: "REJECTED" },
];

export default function ChangesPage() {
  const { can } = useAuth();
  const canReadPending = can("change:read_pending");

  const [changes, setChanges] = useState<ChangeListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<"" | ReviewStatus>(
    canReadPending ? "" : "APPROVED",
  );
  const [projectFilter, setProjectFilter] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const hasLoadedRef = useRef(false);
  const [contentKey, setContentKey] = useState("init");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadChanges = useCallback(async () => {
    if (hasLoadedRef.current) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const qs = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String((page - 1) * PAGE_SIZE),
      });
      if (canReadPending && statusFilter) {
        qs.set("status", statusFilter);
      } else if (!canReadPending) {
        qs.set("status", "APPROVED");
      }
      if (projectFilter) {
        qs.set("projectId", projectFilter);
      }
      if (debouncedSearch) {
        qs.set("q", debouncedSearch);
      }

      const [changeResult, projectData] = await Promise.all([
        apiRequestWithMeta<ChangeListItem[]>(`/changes?${qs.toString()}`),
        apiRequest<ProjectSummary[]>("/projects?limit=100"),
      ]);
      setChanges(changeResult.data);
      setTotalCount(changeResult.totalCount ?? changeResult.data.length);
      setProjects(projectData);
      setContentKey(`${statusFilter}-${projectFilter}-${debouncedSearch}-${page}`);
      hasLoadedRef.current = true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load changes.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canReadPending, statusFilter, projectFilter, debouncedSearch, page]);

  useEffect(() => {
    void loadChanges();
  }, [loadChanges]);

  async function handleExportCsv() {
    setExporting(true);
    try {
      const qs = new URLSearchParams();
      if (canReadPending && statusFilter) {
        qs.set("status", statusFilter);
      } else if (!canReadPending) {
        qs.set("status", "APPROVED");
      }
      if (projectFilter) {
        qs.set("projectId", projectFilter);
      }
      if (debouncedSearch) {
        qs.set("q", debouncedSearch);
      }
      const query = qs.toString();
      await downloadApiFile(
        `/changes/export${query ? `?${query}` : ""}`,
        `futeone-changes-${new Date().toISOString().slice(0, 10)}.csv`,
      );
      toast.success("Change log exported as CSV.");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not export CSV.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={canReadPending ? "Change register" : "Approved updates"}
        title="Changes"
        description={
          canReadPending
            ? "Track pending, approved, and rejected document changes across projects."
            : "Only approved changes relevant to your department appear here."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search changes..."
              ariaLabel="Search changes"
              className="w-full sm:w-56"
            />

            {canReadPending ? (
              <SegmentedTabs
                ariaLabel="Filter by status"
                options={STATUS_OPTIONS}
                value={statusFilter}
                onChange={(nextStatus) => {
                  setStatusFilter(nextStatus);
                  setPage(1);
                }}
              />
            ) : (
              <Badge variant="approved">Approved only</Badge>
            )}

            <Select
              aria-label="Filter by project"
              value={projectFilter}
              onChange={(event) => {
                setProjectFilter(event.target.value);
                setPage(1);
              }}
              className="w-44"
            >
              <option value="">All projects</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </Select>

            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => void handleExportCsv()}
              disabled={exporting || totalCount === 0}
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              Export CSV
            </Button>
          </div>
        }
      />

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : error ? (
        <ErrorState
          title="Unable to load changes"
          description={error}
          action={
            <Button size="md" onClick={() => void loadChanges()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          }
        />
      ) : changes.length === 0 ? (
        <EmptyState
          icon={FileDiff}
          title="No changes match this filter"
          description={
            debouncedSearch
              ? `No changes match "${debouncedSearch}".`
              : canReadPending
                ? "Run a comparison on a project version pair or adjust your filters."
                : "Approved changes affecting your department will appear here once reviewed."
          }
          action={
            debouncedSearch ? (
              <Button size="sm" variant="outline" onClick={() => setSearch("")}>
                Clear search
              </Button>
            ) : (
              <Button asChild size="sm" variant="outline">
                <Link href="/projects">Open projects</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <section
            key={contentKey}
            className={
              refreshing
                ? "grid gap-4 opacity-50 transition-all duration-200 md:grid-cols-2"
                : "animate-futeone-page-enter grid gap-4 transition-all duration-200 md:grid-cols-2"
            }
            aria-label="Change feed"
            aria-busy={refreshing}
          >
            {changes.map((change) => (
              <Card
                key={change.id}
                className="flex min-w-0 flex-col transition-colors hover:border-sage"
              >
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-text-secondary">
                        {change.projectName} · v{change.oldVersionNumber} → v
                        {change.newVersionNumber}
                      </p>
                      <CardTitle className="mt-0.5 truncate">{change.field}</CardTitle>
                    </div>

                    <Badge
                      variant={
                        change.reviewStatus === "APPROVED"
                          ? "approved"
                          : change.reviewStatus === "REJECTED"
                            ? "error"
                            : "pending"
                      }
                    >
                      {change.reviewStatus === "APPROVED" ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : change.reviewStatus === "REJECTED" ? (
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3 w-3" aria-hidden="true" />
                      )}
                      {change.reviewStatus}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col gap-3 pt-2">
                  <div className="rounded-md border border-border bg-canvas px-3 py-2 text-xs">
                    <span className="text-text-secondary">{change.oldValue ?? "Not present"}</span>
                    <span className="mx-2 text-text-secondary">→</span>
                    <span className="font-medium text-text-primary">
                      {change.newValue ?? "Removed"}
                    </span>
                  </div>

                  {change.reviewStatus === "REJECTED" && change.latestDecision?.comment ? (
                    <div className="rounded-md border border-error/30 bg-error-soft px-3 py-2 text-xs text-error">
                      <strong className="font-semibold">Rejection reason: </strong>
                      {change.latestDecision.comment}
                    </div>
                  ) : (
                    <p className="text-sm text-text-secondary">{change.suggestedAction}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={change.impactType === "INFERRED" ? "inferred" : "neutral"}>
                      {change.impactType === "INFERRED" ? "Inferred impact" : "Explicit"}
                    </Badge>
                    {change.affectedDepartments.map((dept) => (
                      <Badge key={dept} variant="neutral">
                        {dept}
                      </Badge>
                    ))}
                  </div>
                </CardContent>

                <CardFooter className="border-t border-border pt-3">
                  <span className="truncate text-xs text-text-secondary">
                    {change.latestDecision
                      ? `${change.latestDecision.decision} by ${change.latestDecision.reviewerName}`
                      : "Awaiting review"}
                  </span>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/changes/${change.id}`}>
                      View
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </section>

          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            totalItems={totalCount}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
