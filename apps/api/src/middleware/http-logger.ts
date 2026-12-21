import type { NextFunction, Request, Response } from "express";
import { getLogger } from "../infrastructure/logger/logger.js";

/**
 * Logs safe operational request metadata without headers, bodies, cookies, or query secrets.
 */
export function httpLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    getLogger().info(
      {
        event: "http.request",
        requestId: req.requestId,
        method: req.method,
        path: req.baseUrl + req.path,
        statusCode: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
      },
      "HTTP request completed",
    );
  });
  next();
}
