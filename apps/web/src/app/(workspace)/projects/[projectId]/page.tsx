"use client";

import type {
  DocumentVersionDetail,
  DocumentVersionSummary,
  ProjectSummary,
} from "@briefline/contracts";
import { ArrowLeft, FileText, History } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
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
  const projectId = params.projectId;
  const { can } = useAuth();

  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [versions, setVersions] = useState<DocumentVersionSummary[]>([]);
  const [previewNew, setPreviewNew] = useState<DocumentVersionDetail | null>(null);
  const [previewOld, setPreviewOld] = useState<DocumentVersionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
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
      const [projectData, versionData] = await Promise.all([
        apiRequest<ProjectSummary>(`/projects/${projectId}`),
        apiRequest<DocumentVersionSummary[]>(`/projects/${projectId}/versions`),
      ]);
      setProject(projectData);
      setVersions(versionData);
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

      const created = await apiRequest<DocumentVersionDetail>(
        `/projects/${projectId}/versions`,
        {
          method: "POST",
          body: formData,
        },
      );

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
        <Button asChild variant="ghost" size="sm" className="w-fit">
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
          description={project.description ?? "Manage immutable brief versions and inspect revisions."}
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
          {previewOld && previewNew ? (
            <Badge variant="neutral">AI comparison queued in Phase 3</Badge>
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
                        isSelected
                          ? "bg-sage-soft/70"
                          : "bg-surface hover:bg-surface-subtle/60",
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
    </div>
  );
}
