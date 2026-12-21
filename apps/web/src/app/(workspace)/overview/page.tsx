"use client";

import type { DashboardSummary } from "@futeone/contracts";
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  CheckSquare,
  Clock,
  FileDiff,
  FileText,
  FolderKanban,
  Upload,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { useAuth } from "@/features/auth/auth-provider";
import { apiRequest } from "@/lib/api-client";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function OverviewPage() {
  const { session, can } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<DashboardSummary>("/dashboard");
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your workspace summary.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const canUpload = can("document:upload");
  const canApprove = can("change:approve");
  const firstProjectId = summary?.projects[0]?.id;

  const subtitle = canApprove
    ? "Here's what needs your review and what changed recently across your projects."
    : canUpload
      ? "Upload revised briefs, compare changes, and track approvals in one place."
      : "Approved project updates and alerts relevant to your team.";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={session?.organisation.name ?? "Workspace"}
        title={`${getGreeting()}, ${session?.user.displayName ?? "there"}`}
        description={subtitle}
        actions={
          <>
            {canApprove ? (
              <Button asChild size="sm">
                <Link href="/approvals">
                  <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  Review pending
                  {summary?.kpis.pendingReviewCount ? ` (${summary.kpis.pendingReviewCount})` : ""}
                </Link>
              </Button>
            ) : canUpload && firstProjectId ? (
              <Button asChild size="sm">
                <Link href={`/projects/${firstProjectId}`}>
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload revision
                </Link>
              </Button>
            ) : (
              <Button asChild size="sm">
                <Link href="/changes">
                  <FileDiff className="h-3.5 w-3.5" aria-hidden="true" />
                  View updates
                </Link>
              </Button>
            )}

            <Button asChild variant="outline" size="sm">
              <Link href="/projects">
                <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                Projects
              </Link>
            </Button>

            <Button asChild variant="outline" size="sm">
              <Link href="/notifications">
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                Alerts
                {summary?.kpis.unreadAlertCount ? ` (${summary.kpis.unreadAlertCount})` : ""}
              </Link>
            </Button>
          </>
        }
      />

      {error ? (
        <ErrorState
          title="Could not load your overview"
          description={error}
          action={
            <Button variant="secondary" size="sm" onClick={() => void loadDashboard()}>
              Retry
            </Button>
          }
        />
      ) : loading || !summary ? (
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Skeleton className="h-72 w-full lg:col-span-2" />
            <Skeleton className="h-72 w-full" />
          </div>
        </div>
      ) : (
        <>
          <section
            aria-label="Summary metrics"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Link href="/projects" className="group">
              <Card className="h-full transition-colors group-hover:border-sage">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between text-text-secondary">
                    <span className="text-xs font-medium">Projects</span>
                    <FolderKanban className="h-4 w-4" aria-hidden="true" />
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-semibold tracking-tight text-text-primary">
                    {summary.kpis.projectCount}
                  </p>
                  <p className="mt-1 text-xs text-text-secondary">
                    {summary.kpis.versionCount} brief{" "}
                    {summary.kpis.versionCount === 1 ? "version" : "versions"} stored
                  </p>
                </CardContent>
              </Card>
            </Link>

            {summary.kpis.pendingReviewCount !== null ? (
              <Link href={canApprove ? "/approvals" : "/changes?status=PENDING"} className="group">
                <Card className="h-full transition-colors group-hover:border-clay">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between text-text-secondary">
                      <span className="text-xs font-medium">Pending review</span>
                      <Clock className="h-4 w-4 text-clay-strong" aria-hidden="true" />
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-3xl font-semibold tracking-tight text-text-primary">
                      {summary.kpis.pendingReviewCount}
                    </p>
                    <p className="mt-1 text-xs text-text-secondary">
                      {summary.kpis.pendingReviewCount === 0
                        ? "All caught up"
                        : "Waiting for approval"}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            ) : (
              <Link href="/projects" className="group">
                <Card className="h-full transition-colors group-hover:border-sage">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between text-text-secondary">
                      <span className="text-xs font-medium">Brief versions</span>
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-3xl font-semibold tracking-tight text-text-primary">
                      {summary.kpis.versionCount}
                    </p>
                    <p className="mt-1 text-xs text-text-secondary">Saved across projects</p>
                  </CardContent>
                </Card>
              </Link>
            )}

            <Link href="/changes" className="group">
              <Card className="h-full transition-colors group-hover:border-sage">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between text-text-secondary">
                    <span className="text-xs font-medium">Approved changes</span>
                    <CheckCircle2 className="h-4 w-4 text-sage-strong" aria-hidden="true" />
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-semibold tracking-tight text-text-primary">
                    {summary.kpis.approvedChangeCount}
                  </p>
                  <p className="mt-1 text-xs text-text-secondary">
                    {summary.kpis.rejectedChangeCount !== null
                      ? `${summary.kpis.rejectedChangeCount} rejected`
                      : "Relevant to your team"}
                  </p>
                </CardContent>
              </Card>
            </Link>

            <Link href="/notifications" className="group">
              <Card className="h-full transition-colors group-hover:border-clay">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between text-text-secondary">
                    <span className="text-xs font-medium">Unread alerts</span>
                    <Bell className="h-4 w-4 text-clay-strong" aria-hidden="true" />
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-semibold tracking-tight text-text-primary">
                    {summary.kpis.unreadAlertCount}
                  </p>
                  <p className="mt-1 text-xs text-text-secondary">
                    {summary.kpis.unreadAlertCount === 0 ? "No new alerts" : "Open your inbox"}
                  </p>
                </CardContent>
              </Card>
            </Link>
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle>Recent changes</CardTitle>
                  <CardDescription>
                    {canApprove || canUpload
                      ? "Latest updates across your project briefs."
                      : "Latest approved updates for your department."}
                  </CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/changes">
                    See all
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {summary.recentChanges.length === 0 ? (
                  <EmptyState
                    icon={FileDiff}
                    title="No changes yet"
                    description="When a brief revision is compared and reviewed, updates appear here."
                  />
                ) : (
                  <ul className="divide-y divide-border rounded-md border border-border">
                    {summary.recentChanges.map((change) => (
                      <li key={change.id}>
                        <Link
                          href={`/changes/${change.id}`}
                          className="flex flex-col gap-2 bg-surface px-4 py-3 transition-colors hover:bg-surface-subtle/60 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-text-primary">
                                {change.field}
                              </span>
                              <span className="text-xs text-text-secondary">
                                {change.projectName} · v{change.oldVersionNumber} → v
                                {change.newVersionNumber}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-text-secondary">
                              {change.oldValue ?? "None"} →{" "}
                              <strong className="font-medium text-text-primary">
                                {change.newValue ?? "Removed"}
                              </strong>
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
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
                              {change.reviewStatus === "APPROVED"
                                ? "Approved"
                                : change.reviewStatus === "REJECTED"
                                  ? "Rejected"
                                  : "Pending"}
                            </Badge>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle>Recent alerts</CardTitle>
                  <CardDescription>Notifications for approved changes.</CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/notifications">Inbox</Link>
                </Button>
              </CardHeader>
              <CardContent>
                {summary.recentAlerts.length === 0 ? (
                  <EmptyState
                    icon={Bell}
                    title="No alerts yet"
                    description={
                      canApprove
                        ? "Alerts are sent to affected teams once you approve a change."
                        : "You'll be notified here whenever a change affecting your team is approved."
                    }
                  />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {summary.recentAlerts.map((alert) => (
                      <li key={alert.id}>
                        <Link
                          href={`/changes/${alert.changeId}`}
                          className="flex items-start gap-2.5 rounded-md border border-border bg-canvas px-3 py-2.5 transition-colors hover:bg-surface-subtle/70"
                        >
                          <span
                            aria-hidden="true"
                            className={
                              alert.readAt
                                ? "mt-1.5 h-2 w-2 shrink-0 rounded-full bg-border"
                                : "mt-1.5 h-2 w-2 shrink-0 rounded-full bg-clay-strong"
                            }
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-text-primary">
                              {alert.title}
                            </p>
                            <p className="mt-0.5 line-clamp-2 text-xs text-text-secondary">
                              {alert.body}
                            </p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>

          <Card>
            <CardHeader className="flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Projects</CardTitle>
                <CardDescription>Jump directly to a project brief and history.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/projects">
                  View all
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {summary.projects.length === 0 ? (
                <p className="text-sm text-text-secondary">No projects available yet.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {summary.projects.map((project) => (
                    <Link
                      key={project.id}
                      href={`/projects/${project.id}`}
                      className="flex flex-col gap-1.5 rounded-md border border-border bg-canvas p-4 transition-colors hover:border-sage hover:bg-surface"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-text-primary">
                          {project.name}
                        </span>
                        <Badge variant={project.latestVersionNumber > 0 ? "approved" : "neutral"}>
                          {project.latestVersionNumber > 0
                            ? `v${project.latestVersionNumber}`
                            : "Empty"}
                        </Badge>
                      </div>
                      <p className="line-clamp-2 text-xs text-text-secondary">
                        {project.description ?? "Brief revision tracking."}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
