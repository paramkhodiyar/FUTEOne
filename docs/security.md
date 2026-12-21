# Security Controls

## Tenant isolation

- Active `organisationId` is derived strictly from the authenticated server-side PostgreSQL session — client-supplied tenant headers or query parameters are never trusted.
- Every repository query filters explicitly by `organisation_id`.
- Composite foreign keys in PostgreSQL (`(organisation_id, id)`, `(organisation_id, project_id, id)`) reject cross-tenant or cross-project inserts at the database level.
- Cross-tenant resource lookups return `404 NOT_FOUND` to avoid leaking resource existence.

## Authentication, sessions & CSRF

- Passwords hashed with **Argon2id** (`64 MiB` memory cost, `3` iterations, `1` parallelism).
- Unknown-email logins execute a dummy Argon2id verification to reduce timing differences, and return an identical generic `401` message.
- Opaque session tokens are stored only as SHA-256 hashes in PostgreSQL; browser cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- All state-changing cookie-authenticated routes verify `x-csrf-token` in constant time and enforce `ALLOWED_ORIGINS` when `Origin` is present.
- `Cache-Control: no-store` is set on all `/api/v1` responses.

## RBAC

Centralized in `packages/contracts/src/permissions.ts` and enforced server-side via `requirePermission(...)`:

| Capability | Designer | Reviewer | Marketing | Sales |
|---|:---:|:---:|:---:|:---:|
| View own-org projects & briefs | Yes | Yes | Yes | Yes |
| Upload version / run comparison / manual verify | Yes | No | No | No |
| View pending & rejected changes | Yes | Yes | No | No |
| Approve or reject changes | No | Yes | No | No |
| View approved changes (dept-scoped for Mkt/Sales) | Yes | Yes | Yes | Yes |
| View audit logs / edit org settings | No | Yes | No | No |
| Read own notifications | Yes | Yes | Yes | Yes |

## Uploads & AI safety

- Only `.txt` and unencrypted text-based `.pdf` files are allowed; PDF magic header (`%PDF-`), binary TXT rejection, file size (`MAX_UPLOAD_BYTES`), and extracted text limits are enforced.
- Originals are written privately with path-traversal protection (`resolveSafePath`).
- Brief text is treated as untrusted data inside the AI prompt.
- Every AI-returned change must pass Zod schema validation **and** exact source-quote + deterministic-diff cross-checking before entering human review.
- AI never auto-approves.

## Rate limits, logging & secrets

- Endpoint-specific in-memory rate limits cover login, uploads, AI comparisons/retries, approval mutations, and general reads (return `429 RATE_LIMITED` + `Retry-After`).
- Pino redacts `password`, `token`, `cookie`, `authorization`, `apiKey`, `DATABASE_URL`, `OPENAI_API_KEY`, and `extractedText`.
- `.env`, runtime `/storage/`, and keys are git-ignored; `/api/v1/auth/demo-accounts` and the demo seed refuse `NODE_ENV=production`.
