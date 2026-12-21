import type { DocumentVersionDetail } from "@briefline/contracts";
import { FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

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
          <span className="text-xs text-text-secondary">{formatBytes(version.sizeBytes)}</span>
        </div>
        <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          <span className="inline-flex items-center gap-1">
            <FileText className="h-3 w-3" aria-hidden="true" />
            {version.mimeType === "application/pdf" ? "PDF" : "TXT"}
          </span>
          <span>·</span>
          <span>Uploaded by {version.uploadedBy.displayName}</span>
          <span>·</span>
          <span>{new Date(version.createdAt).toLocaleString()}</span>
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-4">
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-canvas p-3.5 font-mono text-xs leading-relaxed text-text-primary">
          {version.extractedText}
        </pre>
      </CardContent>
    </Card>
  );
}
