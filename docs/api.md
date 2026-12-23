# API Reference (`/api/v1`)

All responses use standard JSON envelopes:

- **Success:** `{ "success": true, "data": ... }`
- **Error:** `{ "success": false, "error": { "code": "...", "message": "...", "details?": [...], "requestId": "..." } }`

List endpoints supporting pagination (`GET /projects`, `GET /changes`, `GET /notifications`) accept `q`, `limit`, and `offset`, and return the total matching count in the `X-Total-Count` response header.

State-changing authenticated endpoints require the `x-csrf-token` header matching the `futeone_csrf` cookie.

| Method | Endpoint | Auth / Permission | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | API + PostgreSQL readiness check |
| `GET` | `/auth/demo-accounts` | Dev only (`404` otherwise) | Local `.env` demo credentials for quick login |
| `POST` | `/auth/login` | Public (rate-limited) | Verify password, issue session & CSRF cookies |
| `POST` | `/auth/logout` | Session + CSRF | Revoke session & clear cookies |
| `GET` | `/auth/me` | Session | Current user, org, and permissions |
| `GET` | `/organisation` | `organisation:read` | Authenticated org profile & settings |
| `PATCH` | `/organisation/settings` | `change:approve` + CSRF | Update org name, tagline, or approval comment policy |
| `GET` | `/dashboard` | `project:read` | Role-aware KPIs, projects, recent changes, and alerts |
| `GET` | `/projects` | `project:read` | Searchable, paginated tenant projects |
| `GET` | `/projects/:projectId` | `project:read` | Single project detail |
| `GET` | `/projects/:projectId/versions` | `project:read` | Immutable version history |
| `GET` | `/projects/:projectId/versions/:versionId` | `project:read` | Extracted text & metadata for a version |
| `GET` | `/projects/:projectId/versions/:versionId/download` | `project:read` | Download original `.txt`/`.pdf` file (`attachment`, `nosniff`) |
| `POST` | `/projects/:projectId/versions` | `document:upload` + CSRF | Multipart TXT/PDF/DOCX upload (creates next version) |
| `GET` | `/ai/status` | Session | Safe AI provider status & manual fallback flag |
| `POST` | `/comparisons` | `comparison:create` + CSRF | Idempotent deterministic diff + AI comparison |
| `POST` | `/comparisons/:comparisonId/retry` | `comparison:create` + CSRF | Retry failed/pending AI analysis |
| `POST` | `/comparisons/:comparisonId/manual-changes` | `comparison:create` + CSRF | Evidence-checked manual verification fallback |
| `GET` | `/comparisons/:comparisonId` | `project:read` | Comparison diff & authorized changes |
| `GET` | `/projects/:projectId/comparisons` | `project:read` | Comparisons for a project |
| `GET` | `/changes` | `change:read_approved` | Filterable, searchable, paginated changes |
| `GET` | `/changes/export` | `change:read_approved` | Formula-safe CSV export of filtered authorized changes |
| `GET` | `/changes/:changeId` | `change:read_approved` | Change detail + append-only decision history |
| `POST` | `/changes/:changeId/approve` | `change:approve` + CSRF | Atomic approve (optional note unless org requires it) |
| `POST` | `/changes/:changeId/reject` | `change:reject` + CSRF | Atomic reject (required comment, notifies Designer) |
| `POST` | `/changes/:changeId/resolve` | `document:upload` + CSRF | Link a corrected document version to an open rejected change |
| `POST` | `/changes/:changeId/close` | `change:approve` + CSRF | Approve rework and archive a rejected change |
| `PATCH` | `/changes/:changeId/priority` | `document:upload` + CSRF | Update priority (`1`–`3`, `1` = highest) on an open change |
| `GET` | `/notifications` | `notification:read` | Current user's searchable, paginated alerts |
| `GET` | `/notifications/unread-count` | `notification:read` | Unread alert count |
| `PATCH` | `/notifications/:notificationId/read` | `notification:read` + CSRF | Mark alert read or unread |
| `POST` | `/notifications/mark-all-read` | `notification:read` + CSRF | Mark all alerts read |
| `GET` | `/audit` | `change:approve` | Tenant-scoped business audit log |
