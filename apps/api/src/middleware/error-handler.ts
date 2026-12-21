import type { ApiErrorCode, ApiErrorDetail, ApiErrorResponse } from "@briefline/contracts";
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { getLogger } from "../infrastructure/logger/logger.js";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ApiErrorCode;
  public readonly details?: ApiErrorDetail[];

  constructor(
    statusCode: number,
    code: ApiErrorCode,
    message: string,
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: "NOT_FOUND",
      message: "The requested resource was not found.",
      requestId: req.requestId,
    },
  };
  res.status(404).json(payload);
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = req.requestId;

  if (err instanceof AppError) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
        requestId,
      },
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  if (err instanceof ZodError) {
    const details: ApiErrorDetail[] = err.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed.",
        details,
        requestId,
      },
    };
    res.status(400).json(payload);
    return;
  }

  // Handle malformed JSON bodies safely without leaking parser internals.
  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400
  ) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: "BAD_REQUEST",
        message: "Invalid JSON request body.",
        requestId,
      },
    };
    res.status(400).json(payload);
    return;
  }

  getLogger().error(
    {
      event: "http.unhandled_error",
      requestId,
      errorName: err instanceof Error ? err.name : "UnknownError",
      errorMessage: err instanceof Error ? err.message : "Unhandled error",
    },
    "Unhandled API error",
  );

  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred.",
      requestId,
    },
  };
  res.status(500).json(payload);
}
