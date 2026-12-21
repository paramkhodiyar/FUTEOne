# 30-Minute Live Demo Guide

Follow this sequence to cover every section of the practical assessment cleanly.

## 0–5 min · Architecture & database model

- Open [architecture.md](architecture.md) and walk through the modular monolith (`packages/contracts`, `apps/api`, `apps/web`).
- Highlight the direct PostgreSQL (`pg`) schema and SQL migrations in `apps/api/migrations/` (`001`–`007`).
- Explain how composite foreign keys (`(organisation_id, id)`, `(organisation_id, project_id, id)`) enforce tenant isolation at the database level, not just in application code.

## 5–15 min · Core Alpha workflow

1. Sign in as **Alpha Designer** (`alpha-designer@alpha.example`).
2. Open **Projects → Cedar Heights** (or **Harbor Pavilion**).
   - Point out the right-aligned navigation header, immutable **Version graph & history**, downloadable `.txt` / `.pdf` files, and version pair selector.
   - Upload a new `.txt` or text-based `.pdf` revision — show previous versions stay completely untouched.
   - Click **Compare** to show the animated analysis dialog, deterministic line diff, verbatim evidence quotes, `EXPLICIT` / `INFERRED` tags, and anti-hallucination verification (unchanged lines like `Apartment mix: 2 and 3 BHK.` are blocked from being reported).
3. Sign in as **Alpha Reviewer** (`alpha-reviewer@alpha.example`).
   - Show the **Reviewer** role badge in the topbar and the pending KPI on **Home**.
   - Approve one pending change (optional comment) and reject another (required comment) — show the animated confirmation dialog and append-only decision history.
4. Sign in as **Alpha Marketing** (`alpha-marketing@alpha.example`).
   - Open the Topbar notification bell to show the approved alert, click through to `/changes/[changeId]`, and confirm rejected/pending items stay completely hidden.
5. Sign back in as **Alpha Designer** to show the rejection feedback notification in the Topbar bell.

## 15–20 min · Security & access denial

1. While signed in as **Beta Reviewer** (`beta-reviewer@beta.example`), navigate directly to an Alpha project URL `/projects/<alphaProjectId>` → show it returns **Project unavailable** (`404` from the API without leaking existence).
2. Attempt `GET /api/v1/projects/<alphaProjectId>/versions/<versionId>/download` as Beta Reviewer → `404`.
3. While signed in as **Alpha Designer** or **Alpha Marketing**, attempt `POST /api/v1/changes/<changeId>/approve` → `403 FORBIDDEN`.
4. Attempt a mutation without `x-csrf-token` → `403 FORBIDDEN`.

## 20–25 min · Live modification & tests

- Show the isolated automated test suite (`pnpm test` — 7 files, 26 passing tests against `TEST_DATABASE_URL`, with mocked AI so zero API credits are spent).
- Point out `packages/contracts/src/permissions.ts` and `apps/api/src/modules/changes/change.service.ts` as clean places to make an interviewer-requested change (status filter, validation rule, etc.).

## 25–30 min · Failure handling, deployment & scaling to 100 orgs

- Explain the AI fallback: unconfigured/timed-out/invalid AI responses preserve uploaded documents, mark the comparison `FAILED`, and enable **Retry AI** + **Manual verify** against the deterministic diff.
- Walk through [deployment.md](deployment.md) and known trade-offs (in-memory rate limiter → Redis on multi-instance scale; local private storage adapter → S3/R2).
- Show that onboarding a new organisation requires only a new row in `organisations` (name, slug, JSON settings) and user assignments — zero Alpha/Beta code branches.
