import {
  apiErrorResponseSchema,
  type ApiErrorCode,
  type ApiErrorDetail,
  type ApiSuccessResponse,
} from "@futeone/contracts";

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api/v1").replace(/\/$/, "");
const CSRF_COOKIE_NAME = process.env.NEXT_PUBLIC_CSRF_COOKIE_NAME ?? "futeone_csrf";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const UNAUTHORIZED_EVENT = "futeone:unauthorized";

function readCookie(name: string): string | null {
  if (typeof document === "undefined") {
    return null;
  }
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode;
  public readonly details?: ApiErrorDetail[];
  public readonly requestId?: string;

  constructor(params: {
    status: number;
    code: ApiErrorCode;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
    this.requestId = params.requestId;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

export interface ApiResultWithMeta<T> {
  data: T;
  totalCount: number | null;
}

export async function apiRequestWithMeta<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResultWithMeta<T>> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const method = (options.method ?? "GET").toUpperCase();
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;

  const headers = new Headers(options.headers);
  if (!isFormData && options.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (!SAFE_METHODS.has(method) && !headers.has("x-csrf-token")) {
    const csrfToken = readCookie(CSRF_COOKIE_NAME);
    if (csrfToken) {
      headers.set("x-csrf-token", csrfToken);
    }
  }

  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...options,
    method,
    headers,
    credentials: "include",
    cache: "no-store",
    body:
      options.body === undefined
        ? undefined
        : isFormData
          ? (options.body as FormData)
          : JSON.stringify(options.body),
  });

  let rawBody: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    rawBody = await response.json().catch(() => null);
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      typeof window !== "undefined" &&
      !normalizedPath.startsWith("/auth/login") &&
      !normalizedPath.startsWith("/auth/me")
    ) {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }

    const parsedError = apiErrorResponseSchema.safeParse(rawBody);
    if (parsedError.success) {
      throw new ApiClientError({
        status: response.status,
        code: parsedError.data.error.code,
        message: parsedError.data.error.message,
        details: parsedError.data.error.details,
        requestId: parsedError.data.error.requestId,
      });
    }

    throw new ApiClientError({
      status: response.status,
      code: response.status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST",
      message: response.status >= 500 ? "The server encountered an error." : "Request failed.",
    });
  }

  const envelope = rawBody as ApiSuccessResponse<T> | null;
  if (!envelope || envelope.success !== true) {
    throw new ApiClientError({
      status: response.status,
      code: "INTERNAL_ERROR",
      message: "Unexpected API response format.",
    });
  }

  const totalHeader = response.headers.get("x-total-count");
  const totalCount =
    totalHeader !== null && Number.isFinite(Number(totalHeader)) ? Number(totalHeader) : null;

  return { data: envelope.data, totalCount };
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const result = await apiRequestWithMeta<T>(path, options);
  return result.data;
}

function extractFileName(disposition: string | null, fallback: string): string {
  if (!disposition) {
    return fallback;
  }
  const match = disposition.match(/filename="([^"]+)"/i);
  return match?.[1] ? match[1] : fallback;
}

export async function downloadApiFile(path: string, fallbackFileName: string): Promise<void> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined") {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }

    const contentType = response.headers.get("content-type") ?? "";
    const rawBody = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : null;
    const parsedError = apiErrorResponseSchema.safeParse(rawBody);
    if (parsedError.success) {
      throw new ApiClientError({
        status: response.status,
        code: parsedError.data.error.code,
        message: parsedError.data.error.message,
        details: parsedError.data.error.details,
        requestId: parsedError.data.error.requestId,
      });
    }

    throw new ApiClientError({
      status: response.status,
      code: response.status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST",
      message:
        response.status === 404
          ? "File not found or no longer available."
          : "Could not download file.",
    });
  }

  const blob = await response.blob();
  const fileName = extractFileName(response.headers.get("content-disposition"), fallbackFileName);
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}
