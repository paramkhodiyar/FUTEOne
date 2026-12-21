# Architecture

## Overview

FuteOne uses a **modular monolith** inside a `pnpm` workspace monorepo:

- `packages/contracts`: Shared Zod validation schemas, TypeScript types, and the central `ROLE_PERMISSIONS` matrix.
- `apps/api`: Express 5 + TypeScript API using direct PostgreSQL (`pg`) with versioned SQL migrations (`apps/api/migrations/`).
- `apps/web`: Next.js 16 App Router frontend proxying `/api/v1/*` to Express via `rewrites()` so cookies remain same-origin.

---

## System design diagram

```mermaid
flowchart LR
  subgraph Client["Browser Client"]
    UI["Next.js 16 Web App<br/>React 19 + Tailwind v4"]
  end

  subgraph Edge["Same-Origin Web Proxy"]
    RW["Next.js /api/v1 Rewrite<br/>HttpOnly Session + CSRF Cookies"]
  end

  subgraph API["Express 5 Modular Monolith (apps/api)"]
    MW["Security & Middleware<br/>Helmet · CORS · no-store · Request ID<br/>Pino Redacted Logs · Rate Limiter"]
    AUTH["Auth & RBAC<br/>Argon2id · SHA-256 Sessions<br/>CSRF Check · Tenant Derivation"]
    MOD["Domain Modules<br/>organisations · dashboard · projects<br/>documents · comparisons · changes<br/>notifications · audit"]
    DIFF["Deterministic Diff Engine<br/>+ Evidence Verifier"]
  end

  subgraph Infra["Persistence & External Services"]
    PG[("PostgreSQL 15+<br/>Composite Tenant FKs")]
    FS[("Private File Storage<br/>LocalPrivateStorage<br/>(swappable for S3/R2)")]
    AI["AI Provider API<br/>Groq / OpenAI / Compatible<br/>(server-side only)"]
  end

  UI -->|HTTPS / same-origin| RW
  RW --> MW
  MW --> AUTH
  AUTH --> MOD
  MOD --> PG
  MOD --> FS
  MOD --> DIFF
  DIFF --> AI
```

---

## Entity-relationship diagram (ERD)

All tenant-owned tables carry `organisation_id` and composite foreign keys guaranteeing strict multi-tenant and same-project integrity inside PostgreSQL itself.

```mermaid
erDiagram
  organisations ||--o{ users : "owns"
  organisations ||--o{ projects : "owns"
  organisations ||--o{ audit_logs : "records"

  users ||--o{ sessions : "authenticates"
  users ||--o{ document_versions : "uploads"
  users ||--o{ comparisons : "creates"
  users ||--o{ review_decisions : "decides"
  users ||--o{ notifications : "receives"
  users ||--o{ audit_logs : "acts"

  projects ||--o{ document_versions : "contains"
  projects ||--o{ comparisons : "tracks"

  document_versions ||--o{ comparisons : "old_version_id"
  document_versions ||--o{ comparisons : "new_version_id"

  comparisons ||--o{ detected_changes : "produces"

  detected_changes ||--o{ review_decisions : "history"
  detected_changes ||--o{ notifications : "triggers"

  organisations {
    uuid id PK
    text name
    text slug UK
    jsonb settings
    timestamptz created_at
    timestamptz updated_at
  }

  users {
    uuid id PK
    uuid organisation_id FK
    text email UK
    text display_name
    text password_hash
    text role "DESIGNER | REVIEWER | MARKETING | SALES"
    timestamptz created_at
    timestamptz updated_at
  }

  sessions {
    uuid id PK
    text token_hash UK "SHA-256"
    uuid user_id FK
    uuid organisation_id FK
    text csrf_token
    timestamptz expires_at
    timestamptz revoked_at
    timestamptz created_at
    timestamptz last_seen_at
  }

  projects {
    uuid id PK
    uuid organisation_id FK
    text name
    text slug
    text description
    timestamptz created_at
    timestamptz updated_at
  }

  document_versions {
    uuid id PK
    uuid organisation_id FK
    uuid project_id FK
    int version_number
    text file_name
    text mime_type "text/plain | application/pdf"
    int size_bytes
    text sha256
    text storage_key UK
    text extracted_text
    uuid uploaded_by_id FK
    timestamptz created_at
  }

  comparisons {
    uuid id PK
    uuid organisation_id FK
    uuid project_id FK
    uuid old_version_id FK
    uuid new_version_id FK
    text status "PENDING | PROCESSING | COMPLETED | FAILED"
    text summary
    jsonb diff_lines
    text ai_model
    text error_code
    text error_message
    int attempt_count
    uuid created_by_id FK
    timestamptz created_at
    timestamptz updated_at
    timestamptz completed_at
  }

  detected_changes {
    uuid id PK
    uuid organisation_id FK
    uuid project_id FK
    uuid comparison_id FK
    text field
    text change_kind "ADDED | REMOVED | MODIFIED"
    text old_value
    text new_value
    text evidence_old
    text evidence_new
    bool evidence_verified
    text[] affected_departments
    text suggested_action
    text impact_type "EXPLICIT | INFERRED"
    text review_status "PENDING | APPROVED | REJECTED"
    timestamptz created_at
    timestamptz updated_at
  }

  review_decisions {
    uuid id PK
    uuid organisation_id FK
    uuid change_id FK
    uuid reviewer_id FK
    text decision "APPROVED | REJECTED"
    text comment
    timestamptz created_at
  }

  notifications {
    uuid id PK
    uuid organisation_id FK
    uuid user_id FK
    uuid change_id FK
    text type "CHANGE_APPROVED | CHANGE_REJECTED"
    text title
    text body
    timestamptz read_at
    timestamptz created_at
  }

  audit_logs {
    uuid id PK
    uuid organisation_id FK
    uuid actor_id FK
    text event_type
    text target_type
    text target_reference
    jsonb metadata
    timestamptz created_at
  }
```

### Composite foreign-key guarantees

| Constraint | Guarantees |
|---|---|
| `sessions (organisation_id, user_id) -> users (organisation_id, id)` | Sessions cannot bind a user to another org. |
| `document_versions (organisation_id, project_id) -> projects (organisation_id, id)` | Versions cannot attach to another org's project. |
| `document_versions (organisation_id, uploaded_by_id) -> users (organisation_id, id)` | Uploaders must belong to the same org. |
| `comparisons (organisation_id, project_id, old_version_id/new_version_id) -> document_versions` | Comparisons can only pair versions from the **same project and org**. |
| `detected_changes (organisation_id, project_id, comparison_id) -> comparisons` | Changes stay locked to their owning project/org comparison. |
| `review_decisions / notifications` composite FKs | Reviewers and alert recipients always match the change's org. |

---

## Key consistency guarantees

- **Sequential immutable versions:** Uploading locks the parent `projects` row (`FOR UPDATE`) inside a transaction before assigning `MAX(version_number) + 1`.
- **Atomic review decisions:** `POST /changes/:id/approve` and `/reject` execute a conditional `UPDATE ... WHERE review_status = 'PENDING'`, insert into `review_decisions`, insert `notifications` (for affected teams on approve, or Designers on reject feedback), and write `audit_logs` inside one PostgreSQL transaction. Concurrent decisions yield exactly one `200` and one `409 CONFLICT`.
- **Idempotent comparisons:** A unique constraint on `(project_id, old_version_id, new_version_id)` prevents duplicate AI calls for the same version pair.
