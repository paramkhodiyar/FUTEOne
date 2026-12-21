"use client";

import type {
  ComparisonDetail,
  ComparisonSummary,
  DocumentVersionDetail,
  DocumentVersionSummary,
  ProjectSummary,
} from "@futeone/contracts";
import { ArrowLeft, ArrowRight, FileDiff, FileText, History } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AnalysisProgressDialog } from "@/components/comparison/analysis-progress-dialog";
import { DocumentComparisonPreview } from "@/components/documents/document-comparison-preview";
import { UploadDropzone } from "@/components/documents/upload-dropzone";
import { formatBytes } from "@/components/documents/version-preview-pane";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { useAuth } from "@/features/auth/auth-provider";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { cn } from "@/lib/utils";

export default function ProjectDetailPage() {
  const params = useParams<{ projectId: string }>();
  const router = useRouter();
  const projectId = params.projectId;
  const { can } = useAuth();

  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [versions, setVersions] = useState<DocumentVersionSummary[]>([]);
  const [comparisons, setComparisons] = useState<ComparisonSummary[]>([]);
  const [previewNew, setPreviewNew] = useState<DocumentVersionDetail | null>(null);
  const [previewOld, setPreviewOld] = useState<DocumentVersionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPreviewPair = useCallback(
    async (versionList: DocumentVersionSummary[]) => {
      const latest = versionList[0];
      const previous = versionList[1] ?? null;

      if (!latest) {
        setPreviewNew(null);
        setPreviewOld(null);
        return;
      }

      const [latestDetail, previousDetail] = await Promise.all([
        apiRequest<DocumentVersionDetail>(`/projects/${projectId}/versions/${latest.id}`),
        previous
          ? apiRequest<DocumentVersionDetail>(`/projects/${projectId}/versions/${previous.id}`)
          : Promise.resolve(null),
      ]);

      setPreviewNew(latestDetail);
      setPreviewOld(previousDetail);
    },
    [projectId],
  );

  const loadProject = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [projectData, versionData, comparisonData] = await Promise.all([
        apiRequest<ProjectSummary>(`/projects/${projectId}`),
        apiRequest<DocumentVersionSummary[]>(`/projects/${projectId}/versions`),
        apiRequest<ComparisonSummary[]>(`/projects/${projectId}/comparisons`),
      ]);
      setProject(projectData);
      setVersions(versionData);
      setComparisons(comparisonData);
      await loadPreviewPair(versionData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this project.");
    } finally {
      setLoading(false);
    }
  }, [projectId, loadPreviewPair]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  async function handleUpload(file: File) {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const created = await apiRequest<DocumentVersionDetail>(`/projects/${projectId}/versions`, {
        method: "POST",
        body: formData,
      });

      toast.success(`Uploaded ${created.fileName} as v${created.versionNumber}.`);
      await loadProject();
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Upload failed. Please try again.";
      toast.error(message);
    } finally {
      setUploading(false);
    }
  }

  async function handleRunComparison() {
    if (!previewOld || !previewNew) {
      return;
    }
    setComparing(true);
    try {
      const result = await apiRequest<ComparisonDetail>("/comparisons", {
        method: "POST",
        body: {
          projectId,
          oldVersionId: previewOld.id,
          newVersionId: previewNew.id,
        },
      });
      if (result.status === "FAILED") {
        toast.warning("Comparison saved with a recoverable AI error. Opening details.");
      } else {
        toast.success(
          `Comparison v${result.oldVersionNumber} → v${result.newVersionNumber} ready.`,
        );
      }
      router.push(`/comparisons/${result.id}`);
    } catch (err) {
      const message = err instanceof ApiClientError ? err.message : "Could not start comparison.";
      toast.error(message);
    } finally {
      setComparing(false);
    }
  }

  async function handleSelectVersionForPreview(versionId: string) {
    try {
      const selected = await apiRequest<DocumentVersionDetail>(
        `/projects/${projectId}/versions/${versionId}`,
      );
      const index = versions.findIndex((v) => v.id === versionId);
      const priorSummary = index >= 0 ? versions[index + 1] : undefined;
      const prior = priorSummary
        ? await apiRequest<DocumentVersionDetail>(
            `/projects/${projectId}/versions/${priorSummary.id}`,
          )
        : null;

      setPreviewNew(selected);
      setPreviewOld(prior);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load document preview.");
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-44 w-full" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="flex flex-col gap-4">
        <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
          <Link href="/projects">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to projects
          </Link>
        </Button>
        <ErrorState
          title="Project unavailable"
          description={error ?? "This project could not be found."}
          action={
            <Button variant="secondary" size="sm" onClick={() => void loadProject()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const canUpload = can("document:upload");
  const canCompare = can("comparison:create");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
          <Link href="/projects">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to projects
          </Link>
        </Button>
        <PageHeader
          eyebrow={
            project.latestVersionNumber > 0
              ? `Latest version · v${project.latestVersionNumber}`
              : "No versions uploaded yet"
          }
          title={project.name}
          description={
            project.description ?? "Manage immutable brief versions and inspect revisions."
          }
          className="mb-0"
        />
      </div>

      {canUpload ? (
        <Card>
          <CardHeader>
            <CardTitle>Upload new version</CardTitle>
            <CardDescription>
              {project.latestVersionNumber > 0
                ? `Previous versions remain preserved. Uploading creates v${project.latestVersionNumber + 1}.`
                : "Upload the initial project brief (.txt or text-based .pdf)."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <UploadDropzone
              onUpload={handleUpload}
              uploading={uploading}
              latestVersionNumber={project.latestVersionNumber}
            />
          </CardContent>
        </Card>
      ) : null}

      <section aria-label="Document preview" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-text-primary">Document preview</h2>
          {canCompare && previewOld && previewNew ? (
            <Button size="sm" onClick={() => void handleRunComparison()} disabled={comparing}>
              <FileDiff className="h-3.5 w-3.5" aria-hidden="true" />
              {comparing
                ? "Analyzing..."
                : `Compare v${previewOld.versionNumber} → v${previewNew.versionNumber}`}
            </Button>
          ) : null}
        </div>

        {previewNew ? (
          <DocumentComparisonPreview oldVersion={previewOld} newVersion={previewNew} />
        ) : (
          <EmptyState
            icon={FileText}
            title="No document versions yet"
            description={
              canUpload
                ? "Upload Version 1 above to preview its extracted text."
                : "Once a Designer uploads a project brief, it will appear here."
            }
          />
        )}
      </section>

      {comparisons.length > 0 ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <FileDiff className="h-4 w-4 text-text-secondary" aria-hidden="true" />
              <CardTitle>Comparisons</CardTitle>
            </div>
            <CardDescription>
              Open a comparison to inspect line diffs, AI findings, and source evidence.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border rounded-md border border-border">
              {comparisons.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/comparisons/${item.id}`}
                    className="flex flex-col gap-2 bg-surface px-4 py-3 transition-colors hover:bg-surface-subtle/60 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          item.status === "COMPLETED"
                            ? "approved"
                            : item.status === "FAILED"
                              ? "error"
                              : "pending"
                        }
                      >
                        {item.status}
                      </Badge>
                      <span className="text-sm font-medium text-text-primary">
                        v{item.oldVersionNumber} → v{item.newVersionNumber}
                      </span>
                      <span className="text-xs text-text-secondary">
                        {item.changeCount} {item.changeCount === 1 ? "change" : "changes"}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-sage-strong">
                      View analysis
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-text-secondary" aria-hidden="true" />
            <CardTitle>Version history</CardTitle>
          </div>
          <CardDescription>
            Versions are immutable. Select any version to preview it with the version before it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {versions.length === 0 ? (
            <p className="text-sm text-text-secondary">No versions recorded yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {versions.map((version, index) => {
                const isSelected = previewNew?.id === version.id;
                return (
                  <li key={version.id}>
                    <button
                      type="button"
                      onClick={() => void handleSelectVersionForPreview(version.id)}
                      className={cn(
                        "flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors sm:flex-row sm:items-center sm:justify-between",
                        isSelected ? "bg-sage-soft/70" : "bg-surface hover:bg-surface-subtle/60",
                      )}
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <Badge variant={index === 0 ? "approved" : "neutral"}>
                          v{version.versionNumber}
                        </Badge>
                        <span className="truncate text-sm font-medium text-text-primary">
                          {version.fileName}
                        </span>
                        <span className="text-xs text-text-secondary">
                          {formatBytes(version.sizeBytes)}
                        </span>
                      </div>
                      <span className="text-xs text-text-secondary">
                        {version.uploadedBy.displayName} ·{" "}
                        {new Date(version.createdAt).toLocaleString()}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      <AnalysisProgressDialog
        open={comparing}
        versionLabel={
          previewOld && previewNew
            ? `v${previewOld.versionNumber} → v${previewNew.versionNumber}`
            : "latest versions"
        }
      />
    </div>
  );
}
