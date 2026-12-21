"use client";

import { FileUp, Upload } from "lucide-react";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatBytes } from "./version-preview-pane";

const ALLOWED_EXTENSIONS = [".txt", ".pdf"];
const MAX_CLIENT_BYTES = 5 * 1024 * 1024;

export interface UploadDropzoneProps {
  onUpload: (file: File) => Promise<void>;
  uploading: boolean;
  latestVersionNumber: number;
}

export function UploadDropzone({
  onUpload,
  uploading,
  latestVersionNumber,
}: UploadDropzoneProps) {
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
      setClientError("Only .txt and text-based .pdf files are supported.");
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

  async function handleSubmit() {
    if (!selectedFile || uploading) {
      return;
    }
    await onUpload(selectedFile);
    setSelectedFile(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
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
          "flex flex-col items-center justify-center rounded-lg border border-dashed px-5 py-8 text-center transition-colors",
          isDragging
            ? "border-sage-strong bg-sage-soft/60"
            : "border-border bg-canvas hover:bg-surface-subtle/60",
        )}
      >
        <div className="mb-3 rounded-md bg-surface p-2.5 text-text-secondary">
          <FileUp className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-text-primary">
          {selectedFile
            ? selectedFile.name
            : `Drop revised brief here to create v${latestVersionNumber + 1}`}
        </p>
        <p className="mt-1 text-xs text-text-secondary">
          {selectedFile
            ? `${formatBytes(selectedFile.size)} · Ready to upload without overwriting v${latestVersionNumber || 0}.`
            : "Accepts .txt or text-based .pdf up to 5 MB."}
        </p>

        <input
          ref={inputRef}
          type="file"
          accept=".txt,.pdf,text/plain,application/pdf"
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
            {selectedFile ? "Choose another file" : "Browse files"}
          </Button>
          {selectedFile ? (
            <Button
              type="button"
              size="sm"
              onClick={() => void handleSubmit()}
              disabled={uploading}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {uploading ? "Uploading..." : `Upload v${latestVersionNumber + 1}`}
            </Button>
          ) : null}
        </div>
      </div>

      {clientError ? (
        <p
          role="alert"
          className="rounded-md border border-error/40 bg-error-soft px-3 py-2 text-xs font-medium text-error"
        >
          {clientError}
        </p>
      ) : null}
    </div>
  );
}
