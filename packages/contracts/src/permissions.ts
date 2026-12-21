import { z } from "zod";

export const userRoleSchema = z.enum(["DESIGNER", "REVIEWER", "MARKETING", "SALES"]);
export type UserRole = z.infer<typeof userRoleSchema>;

export const departmentSchema = z.enum(["DESIGN", "MARKETING", "SALES"]);
export type Department = z.infer<typeof departmentSchema>;

export const permissionSchema = z.enum([
  "project:read",
  "document:upload",
  "comparison:create",
  "change:read_pending",
  "change:approve",
  "change:reject",
  "change:read_approved",
  "notification:read",
  "organisation:read",
]);
export type Permission = z.infer<typeof permissionSchema>;

/**
 * Central RBAC permission matrix (product baseline from engineering plan Section 3).
 * Enforced server-side by middleware and services; mirrored on web only for UX clarity.
 */
export const ROLE_PERMISSIONS: Readonly<Record<UserRole, readonly Permission[]>> = Object.freeze({
  DESIGNER: Object.freeze<Permission[]>([
    "organisation:read",
    "project:read",
    "document:upload",
    "comparison:create",
    "change:read_pending",
    "change:read_approved",
    "notification:read",
  ]),
  REVIEWER: Object.freeze<Permission[]>([
    "organisation:read",
    "project:read",
    "change:read_pending",
    "change:approve",
    "change:reject",
    "change:read_approved",
    "notification:read",
  ]),
  MARKETING: Object.freeze<Permission[]>([
    "organisation:read",
    "project:read",
    "change:read_approved",
    "notification:read",
  ]),
  SALES: Object.freeze<Permission[]>([
    "organisation:read",
    "project:read",
    "change:read_approved",
    "notification:read",
  ]),
});

export function getPermissionsForRole(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * Explicit mapping from user role to affected notification department (when applicable).
 */
export function getDepartmentForRole(role: UserRole): Department | null {
  switch (role) {
    case "DESIGNER":
      return "DESIGN";
    case "MARKETING":
      return "MARKETING";
    case "SALES":
      return "SALES";
    case "REVIEWER":
      return null;
  }
}
