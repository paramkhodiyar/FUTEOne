import crypto from "node:crypto";
import path from "node:path";
import { extractText } from "unpdf";
import { getEnv } from "../../config/env.js";
import { AppError } from "../../middleware/error-handler.js";

export type AllowedMimeType = "text/plain" | "application/pdf";

export interface ParsedUploadedDocument {
  sanitizedFileName: string;
  extension: ".txt" | ".pdf";
  mimeType: AllowedMimeType;
  sizeBytes: number;
  sha256: string;
  extractedText: string;
}

const PDF_MAGIC = Buffer.from("%PDF-", "ascii");

function sanitizeFileName(originalName: string): string {
  const base = path.basename(originalName || "document");
  // Remove control characters and keep simple safe filename characters.
  const cleaned = base
    .replace(/[\r\n\t\0]/g, "")
    .replace(/[^a-zA-Z0-9._ -]/g, "_")
    .trim();
  return (cleaned || "document").slice(0, 120);
}

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\0/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

function looksLikeBinaryText(buffer: Buffer): boolean {
  // Reject null bytes and excessive non-printable control characters in TXT files.
  let controlCount = 0;
  const sampleLength = Math.min(buffer.length, 4096);
  for (let i = 0; i < sampleLength; i++) {
    const byte = buffer[i]!;
    if (byte === 0) {
      return true;
    }
    if (byte < 0x09 || (byte > 0x0d && byte < 0x20)) {
      controlCount++;
    }
  }
  return sampleLength > 0 && controlCount / sampleLength > 0.05;
}

export async function validateAndExtractDocument(file: {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}): Promise<ParsedUploadedDocument> {
  const env = getEnv();

  if (!file.buffer || file.size === 0 || file.buffer.length === 0) {
    throw new AppError(400, "BAD_REQUEST", "Uploaded file is empty.");
  }

  if (file.buffer.length > env.maxUploadBytes) {
    const maxMb = Math.round((env.maxUploadBytes / (1024 * 1024)) * 10) / 10;
    throw new AppError(400, "BAD_REQUEST", `File exceeds the maximum size limit of ${maxMb} MB.`);
  }

  const sanitizedFileName = sanitizeFileName(file.originalname);
  const ext = path.extname(sanitizedFileName).toLowerCase();

  if (ext !== ".txt" && ext !== ".pdf") {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Only .txt and text-based .pdf files are supported.",
    );
  }

  let mimeType: AllowedMimeType;
  let extractedText: string;

  if (ext === ".txt") {
    const allowedTxtMimes = new Set([
      "text/plain",
      "application/octet-stream", // Some browsers/tools omit text/plain
    ]);
    if (file.mimetype && !allowedTxtMimes.has(file.mimetype.toLowerCase())) {
      throw new AppError(400, "BAD_REQUEST", "Invalid MIME type for a TXT document.");
    }
    if (looksLikeBinaryText(file.buffer)) {
      throw new AppError(400, "BAD_REQUEST", "TXT file contains binary or unreadable data.");
    }

    mimeType = "text/plain";
    extractedText = normalizeExtractedText(file.buffer.toString("utf8"));
  } else {
    const allowedPdfMimes = new Set(["application/pdf", "application/octet-stream"]);
    if (file.mimetype && !allowedPdfMimes.has(file.mimetype.toLowerCase())) {
      throw new AppError(400, "BAD_REQUEST", "Invalid MIME type for a PDF document.");
    }
    if (file.buffer.length < PDF_MAGIC.length || !file.buffer.subarray(0, 5).equals(PDF_MAGIC)) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "The uploaded PDF file is invalid or corrupted (missing PDF header).",
      );
    }

    mimeType = "application/pdf";
    try {
      const result = await extractText(new Uint8Array(file.buffer), { mergePages: true });
      const text = Array.isArray(result.text) ? result.text.join("\n\n") : result.text;
      extractedText = normalizeExtractedText(text ?? "");
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (message.includes("password") || message.includes("encrypt")) {
        throw new AppError(
          400,
          "BAD_REQUEST",
          "Encrypted or password-protected PDFs cannot be processed. Upload an unprotected PDF or TXT file.",
        );
      }
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Could not read text from the PDF. Ensure it is a valid, unencrypted, text-based PDF.",
      );
    }
  }

  if (extractedText.length === 0) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "No readable text was found in this document. Scanned/image-only PDFs are not supported.",
    );
  }

  if (extractedText.length > env.maxExtractedTextChars) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      `Extracted text exceeds the ${env.maxExtractedTextChars.toLocaleString()} character limit.`,
    );
  }

  const sha256 = crypto.createHash("sha256").update(file.buffer).digest("hex");

  return {
    sanitizedFileName,
    extension: ext,
    mimeType,
    sizeBytes: file.buffer.length,
    sha256,
    extractedText,
  };
}
