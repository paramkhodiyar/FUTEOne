# Deployment Guide

FuteOne deploys as two services connected to one managed PostgreSQL database:

- **API (`apps/api`)**: Express 5 server (Render, Railway, Fly.io, AWS ECS, or Azure App Service).
- **Web (`apps/web`)**: Next.js 16 app (Vercel, Render, or Node host) proxying `/api/v1/*` to the API so cookies stay same-origin.

## 1. Database (PostgreSQL 15+)

Provision a managed PostgreSQL database (Neon, Supabase, RDS, or Railway Postgres), then apply versioned SQL migrations from the repo:

```bash
DATABASE_URL="postgresql://..." PG_SSL=true pnpm db:migrate
```

Verify migration status:

```bash
DATABASE_URL="postgresql://..." PG_SSL=true pnpm db:status
```

> Never run `pnpm db:seed` against a real client production database. Only run it on an isolated demo environment with dedicated, strong demo passwords.

## 2. API Environment Variables

Set these strictly in your host's secret manager (never commit `.env`):

| Variable | Production value |
|---|---|
| `NODE_ENV` | `production` |
| `API_PORT` | Host-assigned port (default `4000`) |
| `DATABASE_URL` | Managed PostgreSQL connection URL |
| `PG_SSL` | `true` |
| `TRUST_PROXY` | `true` (behind platform TLS proxy) |
| `COOKIE_SECURE` | `true` |
| `ALLOWED_ORIGINS` | Exact frontend origin, e.g. `https://futeone.example.com` |
| `STORAGE_DIR` | Persistent private volume path (not a public static folder) |
| `MAX_UPLOAD_BYTES` | `5242880` (5 MB) |
| `GROQ_API_KEY` or `OPENAI_API_KEY` | Restricted server-side API key |
| `GROQ_MODEL` / `OPENAI_MODEL` | e.g. `openai/gpt-oss-120b` or `gpt-4o-mini` |
| `LOG_LEVEL` | `info` |

Build & start commands for the API:

```bash
pnpm install --frozen-lockfile
pnpm --filter @futeone/contracts build && pnpm --filter @futeone/api build
node apps/api/dist/server.js
```

Health check path: `GET /api/v1/health`

## 3. Web Environment Variables

| Variable | Production value |
|---|---|
| `API_INTERNAL_URL` | Internal or public HTTPS base URL of the API (no trailing slash) |
| `NEXT_PUBLIC_API_BASE_URL` | `/api/v1` (keeps cookies same-origin through Next.js rewrite) |
| `NEXT_PUBLIC_CSRF_COOKIE_NAME` | `futeone_csrf` |

Build & start commands for the web app:

```bash
pnpm install --frozen-lockfile
pnpm --filter @futeone/contracts build && pnpm --filter @futeone/web build
pnpm --filter @futeone/web start
```

## 4. Post-Deploy Verification Checklist

1. `GET /api/v1/health` returns `{ "success": true, "data": { "status": "ok", "database": "connected" } }`.
2. `GET /api/v1/auth/demo-accounts` returns `404 NOT_FOUND` (confirms dev credentials endpoint is disabled).
3. Login sets `HttpOnly`, `Secure`, `SameSite=Lax` session cookie and readable `futeone_csrf` cookie.
4. Alpha Designer uploads v1/v2, compares them, and triggers a real AI or manual verification flow.
5. Alpha Reviewer approves one change and rejects another with a comment; Marketing sees only the approved change and Designer receives rejection feedback.
6. Beta Reviewer receives `404` when requesting Alpha's project/version/download/change IDs directly.
7. Rotate any API key that was ever used locally or shared during development before handing over the deployment.
