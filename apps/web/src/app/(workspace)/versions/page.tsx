"use client";

import type {
  ChangeListItem,
  ComparisonSummary,
  DocumentVersionDetail,
  DocumentVersionSummary,
  ProjectSummary,
} from "@futeone/contracts";
import { ArrowRight, Download, GitBranch, Loader2, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { VersionPreviewPane } from "@/components/documents/version-preview-pane";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { InteractiveVersionGraph } from "@/components/versions/interactive-version-graph";
import { ApiClientError, apiRequest, downloadApiFile } from "@/lib/api-client";

export default function VersionsPage() {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [versions, setVersions] = useState<DocumentVersionSummary[]>([]);
  const [comparisons, setComparisons] = useState<ComparisonSummary[]>([]);
  const [changes, setChanges] = useState<ChangeListItem[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<DocumentVersionDetail | null>(null);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loadingGraph, setLoadingGraph] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    setLoadingProjects(true);
    setError(null);
    try {
      const list = await apiRequest<ProjectSummary[]>("/projects?limit=100");
      setProjects(list);
      if (list.length > 0) {
        const bestInitial =
          [...list].sort((a, b) => b.versionCount - a.versionCount)[0] ?? list[0]!;
        setSelectedProjectId((prev) => prev || bestInitial.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load projects.");
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  const loadProjectGraph = useCallback(async (projectId: string) => {
    if (!projectId) {
      return;
    }
    setLoadingGraph(true);
    setError(null);
    try {
      const [versionList, comparisonList, changeList] = await Promise.all([
        apiRequest<DocumentVersionSummary[]>(`/projects/${projectId}/versions`),
        apiRequest<ComparisonSummary[]>(`/projects/${projectId}/comparisons`),
        apiRequest<ChangeListItem[]>(`/changes?projectId=${projectId}&limit=100`),
      ]);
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
      setError(err instanceof Error ? err.message : "Could not load version history.");
    } finally {
      setLoadingGraph(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    if (selectedProjectId) {
      void loadProjectGraph(selectedProjectId);
    }
  }, [selectedProjectId, loadProjectGraph]);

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
      const projectName =
        projects.find((p) => p.id === selectedProjectId)?.slug.replace(/[^a-z0-9-]/gi, "") ||
        "project";
      await downloadApiFile(
        `/changes/export?projectId=${selectedProjectId}`,
        `futeone-${projectName}-changes.csv`,
      );
      toast.success("Project change log exported as CSV.");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  }

  if (loadingProjects) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error && projects.length === 0) {
    return (
      <ErrorState
        title="Unable to load versions"
        description={error}
        action={
          <Button size="md" onClick={() => void loadProjects()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </Button>
        }
      />
    );
  }

  if (projects.length === 0) {
    return (
      <EmptyState
        icon={GitBranch}
        title="No projects yet"
        description="Once a project brief is created, its version control graph will appear here."
      />
    );
  }

  const approvedCount = changes.filter((c) => c.reviewStatus === "APPROVED").length;
  const pendingCount = changes.filter((c) => c.reviewStatus === "PENDING").length;
  const rejectedCount = changes.filter((c) => c.reviewStatus === "REJECTED").length;
  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Version control"
        title="Versions"
        description="Explore revision graphs, hover changes to inspect reviewer comments, and download original briefs."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Select project"
              value={selectedProjectId}
              onChange={(event) => setSelectedProjectId(event.target.value)}
              className="w-52"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name} ({project.versionCount}v)
                </option>
              ))}
            </Select>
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
            {selectedProjectId ? (
              <Button asChild size="sm" className="h-9">
                <Link href={`/projects/${selectedProjectId}`}>
                  Open project
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="neutral">{versions.length} versions</Badge>
        <Badge variant="neutral">{comparisons.length} comparisons</Badge>
        <Badge variant="approved">{approvedCount} approved</Badge>
        <Badge variant="pending">{pendingCount} pending</Badge>
        {rejectedCount > 0 ? <Badge variant="error">{rejectedCount} rejected</Badge> : null}
      </div>

      {loadingGraph ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load version graph"
          description={error}
          action={
            <Button size="md" onClick={() => void loadProjectGraph(selectedProjectId)}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          }
        />
      ) : (
        <>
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
