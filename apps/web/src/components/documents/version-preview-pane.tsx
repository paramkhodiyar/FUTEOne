"use client";

import type { DocumentVersionDetail } from "@futeone/contracts";
import { Download, FileText, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiClientError, downloadApiFile } from "@/lib/api-client";

export function formatFileTypeLabel(mimeType: string): string {
  if (mimeType === "application/pdf") {
    return "PDF";
  }
  if (mimeType.includes("wordprocessingml")) {
    return "DOCX";
  }
  return "TXT";
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface VersionPreviewPaneProps {
  label: string;
  version: DocumentVersionDetail;
  badgeVariant?: "neutral" | "approved" | "pending";
}

export function VersionPreviewPane({
  label,
  version,
  badgeVariant = "neutral",
}: VersionPreviewPaneProps) {
  const [downloading, setDownloading] = useState(false);

  async function handleDownload() {
    setDownloading(true);
    try {
      await downloadApiFile(
        `/projects/${version.projectId}/versions/${version.id}/download`,
        version.fileName,
      );
      toast.success(`Downloaded ${version.fileName}`);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Download failed. Please try again.",
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Card className="flex min-w-0 flex-col">
      <CardHeader className="border-b border-border pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Badge variant={badgeVariant}>
              {label} · v{version.versionNumber}
            </Badge>
            <CardTitle className="truncate text-sm">{version.fileName}</CardTitle>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-xs text-text-secondary">{formatBytes(version.sizeBytes)}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => void handleDownload()}
              disabled={downloading}
              aria-label={`Download ${version.fileName}`}
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Download
            </Button>
          </div>
        </div>
        <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          <span className="inline-flex items-center gap-1">
            <FileText className="h-3 w-3" aria-hidden="true" />
            {formatFileTypeLabel(version.mimeType)}
          </span>
          <span>·</span>
          <span>Uploaded by {version.uploadedBy.displayName}</span>
          <span>·</span>
          <span>{new Date(version.createdAt).toLocaleString()}</span>
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-4">
        <pre className="min-h-[8rem] max-h-[26rem] overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-canvas p-3.5 font-mono text-xs leading-relaxed text-text-primary">
          {version.extractedText}
        </pre>
      </CardContent>
    </Card>
  );
}
