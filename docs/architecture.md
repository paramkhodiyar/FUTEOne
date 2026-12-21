# Architecture

## Overview

FuteOne uses a **modular monolith** inside a `pnpm` workspace monorepo:

- `packages/contracts`: Shared Zod validation schemas, TypeScript types, and the central `ROLE_PERMISSIONS` matrix.
- `apps/api`: Express 5 + TypeScript API using direct PostgreSQL (`pg`) with versioned SQL migrations (`apps/api/migrations/`).
- `apps/web`: Next.js 16 App Router frontend proxying `/api/v1/*` to Express via `rewrites()` so cookies remain same-origin.

## Data model

Every tenant-owned table includes `organisation_id` and composite foreign keys guaranteeing no cross-tenant relationships can exist even at the database layer:

1. `organisations` — tenant identity, slug, configurable `settings` JSONB.
2. `users` — tenant-scoped user identity, Argon2id `password_hash`, `role`. `UNIQUE (organisation_id, id)`.
3. `sessions` — server-managed sessions storing SHA-256 `token_hash`, `csrf_token`, expiry, and revocation timestamp.
4. `projects` — organisation-owned projects. `UNIQUE (organisation_id, slug)`.
5. `document_versions` — immutable uploaded versions with sequential `version_number`, SHA-256 checksum, private `storage_key`, and `extracted_text`.
6. `comparisons` — links two versions of the **same project and organisation** (`UNIQUE (project_id, old_version_id, new_version_id)`), stores deterministic `diff_lines`, status lifecycle (`PENDING`/`PROCESSING`/`COMPLETED`/`FAILED`), and retry counter.
7. `detected_changes` — validated change records with verbatim evidence quotes, `evidence_verified` flag, `impact_type` (`EXPLICIT`/`INFERRED`), affected departments, and `review_status`.
8. `review_decisions` — append-only history of Reviewer approvals and rejections with comments.
9. `notifications` — per-recipient persistent in-app alerts (`CHANGE_APPROVED` and `CHANGE_REJECTED`) with `read_at`.
10. `audit_logs` — business/security event trail with safe metadata only.

## Key consistency guarantees

- **Sequential immutable versions:** Uploading locks the parent `projects` row (`FOR UPDATE`) inside a transaction before assigning `MAX(version_number) + 1`.
- **Atomic review decisions:** `POST /changes/:id/approve` and `/reject` execute a conditional `UPDATE ... WHERE review_status = 'PENDING'`, insert into `review_decisions`, insert `notifications` (for affected teams on approve, or Designers on reject feedback), and write `audit_logs` inside one PostgreSQL transaction. Concurrent decisions yield exactly one `200` and one `409 CONFLICT`.
- **Idempotent comparisons:** A unique constraint on `(project_id, old_version_id, new_version_id)` prevents duplicate AI calls for the same version pair.
