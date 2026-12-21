"use client";

import type { ChangeListItem, ProjectSummary, ReviewStatus } from "@futeone/contracts";
import { ArrowRight, CheckCircle2, Clock, FileDiff, XCircle } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { useAuth } from "@/features/auth/auth-provider";
import { apiRequest } from "@/lib/api-client";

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
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<"" | ReviewStatus>(
    canReadPending ? "" : "APPROVED",
  );
  const [projectFilter, setProjectFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadChanges = useCallback(async () => {
    setLoading(true);
    setError(null);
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

      const [changeData, projectData] = await Promise.all([
        apiRequest<ChangeListItem[]>(`/changes?${qs.toString()}`),
        apiRequest<ProjectSummary[]>("/projects"),
      ]);
      setChanges(changeData);
      setProjects(projectData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load changes.");
    } finally {
      setLoading(false);
    }
  }, [canReadPending, statusFilter, projectFilter]);

  useEffect(() => {
    void loadChanges();
  }, [loadChanges]);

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
            {canReadPending ? (
              <div
                role="group"
                aria-label="Filter by status"
                className="flex items-center rounded-md border border-border bg-surface-subtle p-0.5"
              >
                {STATUS_OPTIONS.map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => setStatusFilter(option.value)}
                    className={
                      statusFilter === option.value
                        ? "rounded-sm bg-surface px-2.5 py-1 text-xs font-medium text-text-primary shadow-xs"
                        : "rounded-sm px-2.5 py-1 text-xs font-medium text-text-secondary hover:text-text-primary"
                    }
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            ) : (
              <Badge variant="approved">Approved only</Badge>
            )}

            <select
              aria-label="Filter by project"
              value={projectFilter}
              onChange={(event) => setProjectFilter(event.target.value)}
              className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-text-primary"
            >
              <option value="">All projects</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : error ? (
        <ErrorState
          title="Unable to load changes"
          description={error}
          action={
            <Button variant="secondary" size="sm" onClick={() => void loadChanges()}>
              Retry
            </Button>
          }
        />
      ) : changes.length === 0 ? (
        <EmptyState
          icon={FileDiff}
          title="No changes match this filter"
          description={
            canReadPending
              ? "Run a comparison on a project version pair or adjust your filters."
              : "Approved changes affecting your department will appear here once reviewed."
          }
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/projects">Open projects</Link>
            </Button>
          }
        />
      ) : (
        <section className="grid gap-4 md:grid-cols-2" aria-label="Change feed">
          {changes.map((change) => (
            <Card key={change.id} className="flex min-w-0 flex-col">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-text-secondary">
                      {change.projectName} · v{change.oldVersionNumber} → v{change.newVersionNumber}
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

                <p className="text-sm text-text-secondary">{change.suggestedAction}</p>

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
      )}
    </div>
  );
}
