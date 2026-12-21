import type { UserRole } from "@briefline/contracts";

export interface AuthenticatedContext {
  readonly sessionId: string;
  readonly userId: string;
  readonly organisationId: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: UserRole;
  readonly csrfToken: string;
}

export interface TenantContext {
  readonly organisationId: string;
}

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      auth?: AuthenticatedContext;
      tenant?: TenantContext;
    }
  }
}

export {};
