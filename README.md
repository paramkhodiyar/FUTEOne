# FuteOne

> **Every change, clearly traced.**

FuteOne is a multi-tenant, AI-assisted project brief change management web application built for the FUTÉ Full-Stack AI Developer Practical Assessment.

1. **Designers** upload immutable `.txt` or text-based `.pdf` brief revisions and preview versions side-by-side (or via segmented tabs on mobile).
2. A **deterministic diff engine** + server-side **AI analyzer** (Groq or OpenAI-compatible) identifies semantic changes with verbatim source evidence and `EXPLICIT` / `INFERRED` labels.
3. A **manual verification fallback** lets Designers verify changes directly against the deterministic diff whenever AI is unconfigured or unavailable.
4. **Reviewers** approve (optional note) or reject (required reason) pending changes atomically with append-only decision history and audit logs.
5. **Affected teams** receive persistent in-app notifications in the Topbar bell dropdown (and full `/notifications` inbox). Rejected changes return feedback directly to Designers and never enter Marketing/Sales feeds.

---

## Architecture sketch

```text
Browser (Next.js 16 + React 19 + Tailwind v4)
  │  Same-origin /api/v1 proxy rewrite (HttpOnly session cookie + x-csrf-token)
  ▼
Express 5 API (/api/v1)
  ├── Helmet, CORS, Cache-Control: no-store, Pino redacted logs, Request ID
  ├── Endpoint-specific rate limiting (login, upload, AI comparison, approvals, reads)
  ├── Server-managed sessions (SHA-256 hashed tokens in PostgreSQL)
  ├── Central RBAC middleware (ROLE_PERMISSIONS) + tenant context derivation
  └── Modules: auth, organisations, dashboard, projects, documents, comparisons, changes, notifications, audit
        ├── PostgreSQL (direct `pg` pool + SQL migrations + composite tenant FKs)
        ├── Private local storage adapter (swappable interface for S3/R2)
        └── Server-side Groq / OpenAI-compatible API
```

See [docs/architecture.md](docs/architecture.md), [docs/security.md](docs/security.md), [docs/api.md](docs/api.md), [docs/deployment.md](docs/deployment.md), and [docs/demo-guide.md](docs/demo-guide.md) for details.

---

## Monorepo structure

```text
apps/
  api/        Express 5 + TypeScript + PostgreSQL (`pg`) + SQL migrations + Vitest tests
  web/        Next.js 16 + TypeScript + Tailwind v4 + reusable Radix UI components
packages/
  contracts/  Shared Zod schemas, types, and central RBAC permission matrix
docs/         Architecture, security, and API documentation
```

---

## Local setup

### Prerequisites
- Node.js `>= 20`
- `pnpm` `>= 10`
- PostgreSQL 15+ running locally

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and fill in your local values (never commit `.env`):

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL URL for development (e.g. `postgresql://USER@localhost:5432/futeone_dev`) |
| `TEST_DATABASE_URL` | Dedicated isolated test DB (name must include `test`) |
| `API_PORT` | Express API port (default `4000`) |
| `ALLOWED_ORIGINS` | Allowed browser origins (default `http://localhost:3000`) |
| `COOKIE_SECURE` | Defaults to `true` in production and `false` locally |
| `STORAGE_DIR` | Private upload storage directory (default `./storage/private`) |
| `MAX_UPLOAD_BYTES` | Upload cap in bytes (default `5242880` = 5 MB) |
| `GROQ_API_KEY` | Optional free-tier Groq API key (server-side only) |
| `GROQ_MODEL` | Default `openai/gpt-oss-120b` |
| `OPENAI_API_KEY` | Optional OpenAI API key (server-side only) |
| `OPENAI_MODEL` | Default `gpt-4o-mini` |
| `AI_PROVIDER` / `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | Optional custom OpenAI-compatible provider (e.g. Gemini, OpenRouter) |
| `SEED_ALPHA_DESIGNER_PASSWORD` | Demo seed password (8+ chars, dev only) |
| `SEED_ALPHA_REVIEWER_PASSWORD` | Demo seed password (8+ chars, dev only) |
| `SEED_ALPHA_MARKETING_PASSWORD` | Demo seed password (8+ chars, dev only) |
| `SEED_BETA_REVIEWER_PASSWORD` | Demo seed password (8+ chars, dev only) |

### 3. Create databases, migrate, and seed

```bash
createdb futeone_dev
createdb futeone_test
pnpm db:migrate
pnpm db:seed
```

Seeded synthetic demo accounts (passwords come strictly from your local `.env`):
- `alpha-designer@alpha.example` (Alpha Developments · Designer)
- `alpha-reviewer@alpha.example` (Alpha Developments · Reviewer)
- `alpha-marketing@alpha.example` (Alpha Developments · Marketing)
- `beta-reviewer@beta.example` (Beta Properties · Reviewer)

In `NODE_ENV=development`, `/login` includes a **Dev credentials** toggle switch to fill or quick-login using those local `.env` values. Both the toggle and `/api/v1/auth/demo-accounts` are completely disabled in production (`404`).

### 4. Run locally

```bash
pnpm dev
```

- Web app: `http://localhost:3000`
- API server: `http://127.0.0.1:4000/api/v1/health`

---

## Verification & test commands

```bash
pnpm db:status
pnpm typecheck
pnpm test
pnpm exec eslint --max-warnings 0 .
pnpm format:check
pnpm build
```

Automated tests run strictly against `TEST_DATABASE_URL` (refusing any database name that does not contain `test`), use a PostgreSQL advisory lock to prevent migration races, clean up all created records and temp files, and mock AI responses so normal test runs spend zero API credits.

---

## Onboarding 100 organisations without separate codebases

Every organisation is a row in `organisations` with its own `slug`, `name`, and `settings` JSON (`brandColor`, `tagline`, `requireDecisionComment`). No Alpha/Beta logic is hardcoded anywhere. Every child table enforces tenant ownership via `organisation_id` and composite foreign keys, so onboarding a new organisation requires inserting an `organisations` row and assigning users — zero deployments or forks.

---

## AI usage, safety & approximate cost

- **Providers:** Supports Groq (`openai/gpt-oss-120b`), OpenAI (`gpt-4o-mini`), or any OpenAI-compatible endpoint via env vars.
- **Hallucination guards:** All AI responses are validated with Zod **and** cross-checked verbatim against source text and the deterministic diff. Claims referencing unchanged lines or missing quotes are rejected before review.
- **Untrusted data rule:** Brief text is wrapped in data delimiters and the system prompt explicitly forbids following instructions inside uploaded documents.
- **Fallback:** If AI is unconfigured, times out, or returns invalid JSON, documents remain preserved and users can click **Retry AI** or complete **Manual verification**.
- **Approximate cost:** A typical brief comparison sends ~500–1,500 input tokens and ~300–700 output tokens. On OpenAI `gpt-4o-mini` that is well under \$0.001 per comparison; Groq's free tier runs it at \$0 within rate limits (~1.1s latency observed locally on `openai/gpt-oss-120b`).

---

## Known limitations & deployment notes

- Rate limiting is currently **in-memory** (suitable for a single API instance; use a shared store like Redis if horizontally scaling).
- Uploaded original files use a local private disk adapter (`STORAGE_DIR`) behind a clean `PrivateStorageAdapter` interface ready to swap for S3/R2 on multi-instance hosting.
- Scanned image-only PDFs are intentionally rejected (only text-based PDFs and TXT files are supported).
- Email, SMS, and WhatsApp notifications are out of scope (in-app persistent alerts only).
- **Production checklist:** set `NODE_ENV=production`, `COOKIE_SECURE=true`, `TRUST_PROXY=true`, `PG_SSL=true`, strong `ALLOWED_ORIGINS`, managed PostgreSQL, restricted AI key, and run `pnpm build` + `pnpm db:migrate` (never run `pnpm db:seed` in production).
