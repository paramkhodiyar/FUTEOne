import {
  apiErrorResponseSchema,
  type ApiErrorCode,
  type ApiErrorDetail,
  type ApiSuccessResponse,
} from "@briefline/contracts";

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api/v1").replace(/\/$/, "");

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

/**
 * Single configured API client for all browser requests to `/api/v1`.
 * Sends same-origin credentials so server-managed session cookies work cleanly.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;

  const headers = new Headers(options.headers);
  if (!isFormData && options.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...options,
    headers,
    credentials: "include",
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

  return envelope.data;
}
