# FuteOne

> **Every change, clearly traced.**

FuteOne is a multi-tenant, AI-assisted project brief change management platform built for the FUTÉ Full-Stack AI Developer Practical Assessment and co-developed with **Antigravity Gemini**.

It tracks every revision of a real-estate project brief from upload through evidence-backed analysis, human approval, rework, archival, and department notifications — supporting multiple independent organisations inside a single reusable codebase.

---

## End-to-end workflow

```mermaid
flowchart LR
  D["Designer<br/>Uploads v1 / v2 / v3<br/>(.txt, .pdf, .docx)"] --> DIFF["Deterministic Diff<br/>+ Evidence Validator"]
  DIFF --> AI["Server-Side AI<br/>(Groq / OpenAI-compatible)"]
  DIFF --> MAN["Manual Verification<br/>(Fallback if AI is down)"]
  AI --> REV["Reviewer · New Approvals<br/>Approve or Reject (comment required)"]
  MAN --> REV
  REV -->|Approved| FEED["Approved Change Feed<br/>+ Marketing / Sales Alerts"]
  REV -->|Rejected + reason| REW["Designer · Revisions<br/>Inspects details, sets Priority 1–3,<br/>uploads corrected version"]
  REW --> REAPP["Reviewer · Reapprovals<br/>Sorted by Priority (1 → 3, earliest)"]
  REAPP -->|Approved| ARCH["Archive<br/>(Closed & read-only)"]
```

---

## System design

```mermaid
flowchart LR
  subgraph Client["Browser Client"]
    UI["Next.js 16 + React 19<br/>Tailwind v4 · Interactive SVG Graph"]
  end

  subgraph Edge["Same-Origin Proxy"]
    RW["/api/v1 Rewrite<br/>HttpOnly Session + CSRF Cookies"]
  end

  subgraph API["Express 5 Modular Monolith (apps/api)"]
    MW["Helmet · CORS · no-store · Request ID<br/>Redacted Pino Logs · Rate Limiting"]
    AUTH["Argon2id · SHA-256 Sessions<br/>Central RBAC · Tenant Context"]
    DOM["Modules: auth · organisations · dashboard<br/>projects · documents · comparisons<br/>changes · notifications · audit"]
  end

  subgraph Infra["Storage & Services"]
    PG[("PostgreSQL 15+<br/>Composite Tenant FKs")]
    FS[("Private Storage<br/>TXT / PDF / DOCX originals")]
    LLM["AI API<br/>(Server-side only)"]
  end

  UI --> RW --> MW --> AUTH --> DOM
  DOM --> PG
  DOM --> FS
  DOM --> LLM
```

---

## Database ERD

Every tenant-owned table includes `organisation_id` and composite foreign keys so PostgreSQL itself prevents cross-tenant or cross-project data links.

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

  projects ||--o{ document_versions : "contains"
  projects ||--o{ comparisons : "tracks"

  document_versions ||--o{ comparisons : "old / new"
  document_versions ||--o{ detected_changes : "rework version"

  comparisons ||--o{ detected_changes : "produces"
  detected_changes ||--o{ review_decisions : "history"
  detected_changes ||--o{ notifications : "triggers"

  organisations {
    uuid id PK
    text name
    text slug UK
    jsonb settings
  }
  users {
    uuid id PK
    uuid organisation_id FK
    text email UK
    text role "DESIGNER | REVIEWER | MARKETING | SALES"
  }
  sessions {
    uuid id PK
    text token_hash UK
    uuid user_id FK
    uuid organisation_id FK
    text csrf_token
  }
  projects {
    uuid id PK
    uuid organisation_id FK
    text name
    text slug
  }
  document_versions {
    uuid id PK
    uuid organisation_id FK
    uuid project_id FK
    int version_number
    text mime_type "txt | pdf | docx"
    text storage_key UK
    text extracted_text
  }
  comparisons {
    uuid id PK
    uuid organisation_id FK
    uuid project_id FK
    uuid old_version_id FK
    uuid new_version_id FK
    text status "PENDING | PROCESSING | COMPLETED | FAILED"
    jsonb diff_lines
  }
  detected_changes {
    uuid id PK
    uuid organisation_id FK
    uuid project_id FK
    uuid comparison_id FK
    text field
    text review_status "PENDING | APPROVED | REJECTED"
    int priority "1..3"
    uuid resolved_by_version_id FK
    timestamptz closed_at
  }
  review_decisions {
    uuid id PK
    uuid organisation_id FK
    uuid change_id FK
    uuid reviewer_id FK
    text decision "APPROVED | REJECTED"
    text comment
  }
  notifications {
    uuid id PK
    uuid organisation_id FK
    uuid user_id FK
    uuid change_id FK
    text type "CHANGE_APPROVED | CHANGE_REJECTED"
    timestamptz read_at
  }
  audit_logs {
    uuid id PK
    uuid organisation_id FK
    uuid actor_id FK
    text event_type
    jsonb metadata
  }
```

---

## Project structure

```text
FuteOne/
├── apps/
│   ├── api/                 Express 5 modular monolith + PostgreSQL (`pg`)
│   │   ├── migrations/      Versioned SQL schema migrations (001–010)
│   │   ├── sample-briefs/   Fictional demo briefs (Cedar Heights, Harbor Pavilion, Orchard Terrace, Maple Court)
│   │   └── src/
│   │       ├── config/      Zod-validated environment config
│   │       ├── infrastructure/  PostgreSQL pool, private storage, Pino logger, AI client
│   │       ├── middleware/  Auth, CSRF, RBAC, rate limiting, error handler
│   │       ├── modules/     Domain modules (auth, projects, documents, comparisons, changes, notifications, dashboard, organisations, audit)
│   │       └── scripts/     Idempotent demo seed script
│   └── web/                 Next.js 16 App Router frontend (Tailwind v4)
│       └── src/
│           ├── app/         Workspace routes: /overview, /projects, /versions, /revisions, /changes, /approvals, /notifications, /settings
│           ├── components/  Reusable UI primitives, SVG version graph, project picker, upload dropzone, dialogs
│           ├── features/    Auth provider & session state
│           └── lib/         Same-origin API client & safe file downloader
├── packages/
│   └── contracts/           Shared Zod schemas, API types, and central RBAC matrix (`ROLE_PERMISSIONS`)
└── docs/                    Deep-dive guides (architecture, API, security, deployment, demo script)
```

---

## Key workspace pages

| Route | Purpose |
|---|---|
| `/overview` | Role-aware KPIs, quick actions, recent changes, and latest alerts |
| `/projects` | Searchable, paginated project list with architectural icon cards |
| `/projects/[projectId]` | Immutable `.txt` / `.pdf` / `.docx` uploads, side-by-side preview, arbitrary pair selector, and secure downloads |
| `/versions` | Scalable Cards/Table project directory leading to the **interactive SVG node-and-edge version graph** with hover cards & reviewer comments |
| `/revisions` | Dedicated searchable, paginated **Needs rework** & **Archive** space for rejected items |
| `/approvals` | Split **New approvals** & **Reapprovals** queues with search, project picker, and **Priority (1 → 3, earliest)** sorting |
| `/changes` | Role-scoped change register with search, sliding status tabs, pagination, and formula-safe **Export CSV** |
| `/notifications` | Full searchable alert inbox linked from the Topbar notification bell |
| `/settings` | Organisation name, tagline, and configurable approval comment policy |

---

## Multi-tenancy without separate codebases

Each organisation is a row in `organisations` with its own `slug`, `name`, and JSON `settings`. No Alpha/Beta logic is hardcoded anywhere — adding a new client organisation requires only inserting an organisation row and assigning users.

---

## Documentation

- [Architecture & composite FK guarantees](docs/architecture.md)
- [API reference](docs/api.md)
- [Security controls](docs/security.md)
- [Deployment guide](docs/deployment.md)
- [30-minute live demo script](docs/demo-guide.md)
