"use client";

import type {
  ChangeListItem,
  ComparisonSummary,
  DocumentVersionDetail,
  DocumentVersionSummary,
  ProjectSummary,
} from "@futeone/contracts";
import { ArrowLeft, ArrowRight, Download, GitBranch, Loader2, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { VersionPreviewPane } from "@/components/documents/version-preview-pane";
import { PageHeader } from "@/components/layout/page-header";
import { ProjectIcon } from "@/components/projects/project-icon";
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
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { InteractiveVersionGraph } from "@/components/versions/interactive-version-graph";
import { ApiClientError, apiRequest, apiRequestWithMeta, downloadApiFile } from "@/lib/api-client";

const DIRECTORY_PAGE_SIZE = 9;

type ViewMode = "cards" | "table";

const VIEW_MODE_OPTIONS: readonly { label: string; value: ViewMode }[] = [
  { label: "Cards", value: "cards" },
  { label: "Table", value: "table" },
];

function VersionsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedProjectId = searchParams.get("projectId") ?? "";

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [totalProjects, setTotalProjects] = useState(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [loadingDirectory, setLoadingDirectory] = useState(true);
  const [directoryError, setDirectoryError] = useState<string | null>(null);

  const [activeProject, setActiveProject] = useState<ProjectSummary | null>(null);
  const [versions, setVersions] = useState<DocumentVersionSummary[]>([]);
  const [comparisons, setComparisons] = useState<ComparisonSummary[]>([]);
  const [changes, setChanges] = useState<ChangeListItem[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<DocumentVersionDetail | null>(null);
  const [loadingGraph, setLoadingGraph] = useState(false);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadDirectory = useCallback(async () => {
    setLoadingDirectory(true);
    setDirectoryError(null);
    try {
      const qs = new URLSearchParams({
        limit: String(DIRECTORY_PAGE_SIZE),
        offset: String((page - 1) * DIRECTORY_PAGE_SIZE),
      });
      if (debouncedSearch) {
        qs.set("q", debouncedSearch);
      }
      const result = await apiRequestWithMeta<ProjectSummary[]>(`/projects?${qs.toString()}`);
      setProjects(result.data);
      setTotalProjects(result.totalCount ?? result.data.length);
    } catch (err) {
      setDirectoryError(err instanceof Error ? err.message : "Could not load projects.");
    } finally {
      setLoadingDirectory(false);
    }
  }, [page, debouncedSearch]);

  const loadProjectGraph = useCallback(async (projectId: string) => {
    setLoadingGraph(true);
    setGraphError(null);
    try {
      const [projectDetail, versionList, comparisonList, changeList] = await Promise.all([
        apiRequest<ProjectSummary>(`/projects/${projectId}`),
        apiRequest<DocumentVersionSummary[]>(`/projects/${projectId}/versions`),
        apiRequest<ComparisonSummary[]>(`/projects/${projectId}/comparisons`),
        apiRequest<ChangeListItem[]>(`/changes?projectId=${projectId}&limit=100`),
      ]);
      setActiveProject(projectDetail);
      setVersions(versionList);
      setComparisons(comparisonList);
      setChanges(changeList);

      const latest = versionList[0];
      if (latest) {
        const detail = await apiRequest<DocumentVersionDetail>(
          `/projects/${projectId}/versions/${latest.id}`,
        );
        setSelectedVersion(detail);
      } else {
        setSelectedVersion(null);
      }
    } catch (err) {
      setActiveProject(null);
      setGraphError(err instanceof Error ? err.message : "Could not load version history.");
    } finally {
      setLoadingGraph(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedProjectId) {
      void loadDirectory();
    } else {
      void loadProjectGraph(selectedProjectId);
    }
  }, [selectedProjectId, loadDirectory, loadProjectGraph]);

  function openProjectGraph(projectId: string) {
    if (!projectId) {
      router.push("/versions");
      return;
    }
    router.push(`/versions?projectId=${encodeURIComponent(projectId)}`);
  }

  async function handleSelectVersion(versionId: string) {
    if (!selectedProjectId) {
      return;
    }
    try {
      const detail = await apiRequest<DocumentVersionDetail>(
        `/projects/${selectedProjectId}/versions/${versionId}`,
      );
      setSelectedVersion(detail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load selected version.");
    }
  }

  async function handleExportProjectCsv() {
    if (!selectedProjectId) {
      return;
    }
    setExporting(true);
    try {
      const slug = activeProject?.slug.replace(/[^a-z0-9-]/gi, "") || "project";
      await downloadApiFile(
        `/changes/export?projectId=${selectedProjectId}`,
        `futeone-${slug}-changes.csv`,
      );
      toast.success("Project change log exported as CSV.");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  }

  if (!selectedProjectId) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Version control"
          title="Versions"
          description="Pick any project to open its interactive revision graph, hover reviewer comments, and download original files."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search projects..."
                ariaLabel="Search projects"
                className="w-full sm:w-60"
              />
              <SegmentedTabs
                ariaLabel="Choose layout view"
                options={VIEW_MODE_OPTIONS}
                value={viewMode}
                onChange={setViewMode}
              />
            </div>
          }
        />

        {loadingDirectory ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-44 w-full" />
          </div>
        ) : directoryError ? (
          <ErrorState
            title="Unable to load projects"
            description={directoryError}
            action={
              <Button size="md" onClick={() => void loadDirectory()}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            }
          />
        ) : projects.length === 0 ? (
          <EmptyState
            icon={GitBranch}
            title={debouncedSearch ? "No matching projects" : "No projects yet"}
            description={
              debouncedSearch
                ? `No projects match "${debouncedSearch}".`
                : "Projects added for your organisation will appear here."
            }
            action={
              debouncedSearch ? (
                <Button variant="outline" size="sm" onClick={() => setSearch("")}>
                  Clear search
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {viewMode === "cards" ? (
              <section
                key="cards"
                className="animate-futeone-page-enter grid gap-4 md:grid-cols-2 lg:grid-cols-3"
                aria-label="Project version directory"
              >
                {projects.map((project) => (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => openProjectGraph(project.id)}
                    className="group text-left"
                  >
                    <Card className="flex h-full flex-col transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-sage group-hover:shadow-sm">
                      <CardHeader>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <ProjectIcon slug={project.slug} size="lg" />
                            <div className="min-w-0">
                              <CardTitle className="truncate">{project.name}</CardTitle>
                              <p className="mt-0.5 text-xs text-text-secondary">
                                {project.versionCount}{" "}
                                {project.versionCount === 1 ? "version" : "versions"}
                              </p>
                            </div>
                          </div>
                          <Badge variant={project.latestVersionNumber > 0 ? "approved" : "neutral"}>
                            {project.latestVersionNumber > 0
                              ? `v${project.latestVersionNumber}`
                              : "Empty"}
                          </Badge>
                        </div>
                        <CardDescription className="line-clamp-2 pt-1.5">
                          {project.description ?? "Project brief revision tracking."}
                        </CardDescription>
                      </CardHeader>
                      <CardFooter className="mt-auto border-t border-border pt-3">
                        <span className="text-xs text-text-secondary">
                          Updated {new Date(project.updatedAt).toLocaleDateString()}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-sage-strong transition-transform group-hover:translate-x-0.5">
                          View graph
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </CardFooter>
                    </Card>
                  </button>
                ))}
              </section>
            ) : (
              <section
                key="table"
                className="animate-futeone-page-enter overflow-x-auto rounded-lg border border-border bg-surface"
                aria-label="Project version table"
              >
                <table className="w-full min-w-[36rem] text-left text-sm">
                  <thead className="border-b border-border bg-canvas text-xs uppercase tracking-wide text-text-secondary">
                    <tr>
                      <th className="px-4 py-3 font-medium">Project</th>
                      <th className="px-4 py-3 font-medium">Versions</th>
                      <th className="px-4 py-3 font-medium">Latest</th>
                      <th className="px-4 py-3 font-medium">Updated</th>
                      <th className="px-4 py-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {projects.map((project) => (
                      <tr
                        key={project.id}
                        onClick={() => openProjectGraph(project.id)}
                        className="cursor-pointer transition-colors hover:bg-sage-soft/35"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <ProjectIcon slug={project.slug} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-text-primary">
                                {project.name}
                              </p>
                              {project.description ? (
                                <p className="max-w-xs truncate text-xs text-text-secondary">
                                  {project.description}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-text-secondary">
                          {project.versionCount}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={project.latestVersionNumber > 0 ? "approved" : "neutral"}>
                            {project.latestVersionNumber > 0
                              ? `v${project.latestVersionNumber}`
                              : "Empty"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-text-secondary">
                          {new Date(project.updatedAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-sage-strong">
                            View graph
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            <Pagination
              page={page}
              pageSize={DIRECTORY_PAGE_SIZE}
              totalItems={totalProjects}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    );
  }

  const approvedCount = changes.filter((c) => c.reviewStatus === "APPROVED").length;
  const pendingCount = changes.filter((c) => c.reviewStatus === "PENDING").length;
  const rejectedCount = changes.filter((c) => c.reviewStatus === "REJECTED").length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Version control"
        title={activeProject?.name ?? "Version graph"}
        description="Hover changes to inspect reviewer comments, click nodes to preview snapshots, and download original files."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ProjectPicker
              value={selectedProjectId}
              selectedLabel={activeProject?.name}
              allowAll={false}
              onChange={(nextId) => openProjectGraph(nextId)}
              title="Switch project"
              description="Browse and search projects to inspect their version history."
            />
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => void handleExportProjectCsv()}
              disabled={exporting || changes.length === 0}
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              Export CSV
            </Button>
            <Button asChild size="sm" className="h-9">
              <Link href={`/projects/${selectedProjectId}`}>
                Open project
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-9">
              <Link href="/versions">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                All projects
              </Link>
            </Button>
          </div>
        }
      />

      {loadingGraph ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : graphError ? (
        <ErrorState
          title="Could not load version graph"
          description={graphError}
          action={
            <Button size="md" onClick={() => void loadProjectGraph(selectedProjectId)}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">{versions.length} versions</Badge>
            <Badge variant="neutral">{comparisons.length} comparisons</Badge>
            <Badge variant="approved">{approvedCount} approved</Badge>
            <Badge variant="pending">{pendingCount} pending</Badge>
            {rejectedCount > 0 ? <Badge variant="error">{rejectedCount} rejected</Badge> : null}
          </div>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-sage-strong" aria-hidden="true" />
                <CardTitle>{activeProject?.name ?? "Project"} revision timeline</CardTitle>
              </div>
              <CardDescription>
                Interactive history across immutable `.txt`, `.pdf`, and `.docx` uploads.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <InteractiveVersionGraph
                projectId={selectedProjectId}
                versions={versions}
                comparisons={comparisons}
                changes={changes}
                selectedVersionId={selectedVersion?.id ?? null}
                onSelectVersion={(versionId) => void handleSelectVersion(versionId)}
              />
            </CardContent>
          </Card>

          {selectedVersion ? (
            <section aria-label="Selected revision snapshot" className="flex flex-col gap-2">
              <h2 className="text-base font-semibold text-text-primary">Selected snapshot</h2>
              <VersionPreviewPane
                label={
                  selectedVersion.versionNumber === versions[0]?.versionNumber
                    ? "Latest"
                    : "Revision"
                }
                version={selectedVersion}
                badgeVariant={
                  selectedVersion.versionNumber === versions[0]?.versionNumber
                    ? "approved"
                    : "neutral"
                }
              />
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

export default function VersionsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <VersionsContent />
    </Suspense>
  );
}
