"use client";

import type { ChangeListItem, ProjectSummary } from "@futeone/contracts";
import { CheckSquare, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChangeDecisionActions } from "@/components/changes/change-decision-actions";
import { DetectedChangeCard } from "@/components/comparison/detected-change-card";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { useAuth } from "@/features/auth/auth-provider";
import { apiRequest } from "@/lib/api-client";

export default function ApprovalsPage() {
  const { can } = useAuth();
  const [changes, setChanges] = useState<ChangeListItem[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canApprove = can("change:approve");

  const loadQueue = useCallback(async () => {
    if (!canApprove) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ status: "PENDING" });
      if (selectedProjectId) {
        qs.set("projectId", selectedProjectId);
      }

      const [pendingChanges, projectList] = await Promise.all([
        apiRequest<ChangeListItem[]>(`/changes?${qs.toString()}`),
        apiRequest<ProjectSummary[]>("/projects"),
      ]);
      setChanges(pendingChanges);
      setProjects(projectList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load pending approvals.");
    } finally {
      setLoading(false);
    }
  }, [canApprove, selectedProjectId]);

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
        description="Inspect source evidence and approve or reject pending changes with a comment."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by project"
              value={selectedProjectId}
              onChange={(event) => setSelectedProjectId(event.target.value)}
              className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-text-primary"
            >
              <option value="">All projects</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
            <Badge variant="pending">{changes.length} pending</Badge>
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
            <Button variant="secondary" size="sm" onClick={() => void loadQueue()}>
              Retry
            </Button>
          }
        />
      ) : changes.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No pending changes"
          description="All detected changes for the selected filter have been reviewed."
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/changes">Open change feed</Link>
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {changes.map((change) => (
            <div key={change.id} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-text-secondary">
                <span>
                  Project: <strong className="text-text-primary">{change.projectName}</strong> · v
                  {change.oldVersionNumber} → v{change.newVersionNumber}
                </span>
                <div className="flex items-center gap-3">
                  <Link
                    href={`/comparisons/${change.comparisonId}`}
                    className="underline-offset-2 hover:text-text-primary hover:underline"
                  >
                    Source comparison
                  </Link>
                  <Link
                    href={`/changes/${change.id}`}
                    className="underline-offset-2 hover:text-text-primary hover:underline"
                  >
                    Details &amp; history
                  </Link>
                </div>
              </div>

              <DetectedChangeCard
                change={change}
                oldVersionLabel={`v${change.oldVersionNumber}`}
                newVersionLabel={`v${change.newVersionNumber}`}
                actionSlot={
                  <ChangeDecisionActions
                    changeId={change.id}
                    fieldLabel={change.field}
                    reviewStatus={change.reviewStatus}
                    onDecided={() => {
                      setChanges((prev) => prev.filter((item) => item.id !== change.id));
                    }}
                  />
                }
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
