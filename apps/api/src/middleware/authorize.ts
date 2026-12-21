import { hasPermission, type Permission } from "@briefline/contracts";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { AppError } from "./error-handler.js";

/**
 * Central RBAC route guard. Always run after `authenticate`.
 */
export function requirePermission(...requiredPermissions: Permission[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth || !req.tenant) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
    }

    const allowed = requiredPermissions.every((permission) =>
      hasPermission(req.auth!.role, permission),
    );

    if (!allowed) {
      throw new AppError(403, "FORBIDDEN", "You do not have permission to perform this action.");
    }

    next();
  };
}
