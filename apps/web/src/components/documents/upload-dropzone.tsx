"use client";

import { FileText, FileUp, Loader2, Upload, X } from "lucide-react";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatBytes } from "./version-preview-pane";

const ALLOWED_EXTENSIONS = [".txt", ".pdf", ".docx"];
const MAX_CLIENT_BYTES = 5 * 1024 * 1024;

export interface UploadDropzoneProps {
  onUpload: (file: File) => Promise<void>;
  uploading: boolean;
  latestVersionNumber: number;
}

export function UploadDropzone({ onUpload, uploading, latestVersionNumber }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  function selectFile(file: File | null) {
    setClientError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const lower = file.name.toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!validExt) {
      setClientError("Only .txt, text-based .pdf, and .docx files are supported.");
      setSelectedFile(null);
      return;
    }
    if (file.size === 0) {
      setClientError("Selected file is empty.");
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_CLIENT_BYTES) {
      setClientError("File exceeds the 5 MB limit.");
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    selectFile(event.target.files?.[0] ?? null);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files?.[0] ?? null);
  }

  function clearFile() {
    setSelectedFile(null);
    setClientError(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  async function handleSubmit() {
    if (!selectedFile || uploading) {
      return;
    }
    await onUpload(selectedFile);
    clearFile();
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border border-dashed px-5 py-8 text-center transition-all duration-200",
          isDragging
            ? "scale-[1.01] border-sage-strong bg-sage-soft/70"
            : selectedFile
              ? "border-sage bg-sage-soft/25"
              : "border-border bg-canvas hover:border-sage/70 hover:bg-surface-subtle/50",
        )}
      >
        <div
          className={cn(
            "mb-3 flex h-11 w-11 items-center justify-center rounded-full transition-colors",
            selectedFile ? "bg-sage-soft text-sage-strong" : "bg-surface text-text-secondary",
          )}
        >
          {uploading ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : selectedFile ? (
            <FileText className="h-5 w-5" aria-hidden="true" />
          ) : (
            <FileUp className="h-5 w-5" aria-hidden="true" />
          )}
        </div>

        <p className="text-sm font-semibold text-text-primary">
          {uploading
            ? `Uploading ${selectedFile?.name ?? "brief"} as v${latestVersionNumber + 1}…`
            : selectedFile
              ? selectedFile.name
              : `Drop a revised brief to create v${latestVersionNumber + 1}`}
        </p>

        <p className="mt-1 text-xs text-text-secondary">
          {selectedFile
            ? `${formatBytes(selectedFile.size)} · Previous versions remain immutable and preserved.`
            : "Drag & drop or browse a brief file (up to 5 MB)."}
        </p>

        <div className="mt-2.5 flex items-center gap-1.5">
          <Badge variant="neutral">.TXT</Badge>
          <Badge variant="neutral">.PDF (text-based)</Badge>
          <Badge variant="neutral">.DOCX</Badge>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".txt,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          aria-label="Choose brief file"
          onChange={handleChange}
          disabled={uploading}
        />

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
          >
            {selectedFile ? "Change file" : "Browse files"}
          </Button>

          {selectedFile ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFile}
                disabled={uploading}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleSubmit()}
                disabled={uploading}
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {uploading ? "Uploading…" : `Upload v${latestVersionNumber + 1}`}
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {clientError ? (
        <p
          role="alert"
          className="animate-futeone-page-enter rounded-md border border-error/40 bg-error-soft px-3 py-2 text-xs font-medium text-error"
        >
          {clientError}
        </p>
      ) : null}
    </div>
  );
}
