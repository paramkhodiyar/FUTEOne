# Project Change Desk --- Product & Engineering Plan

> **Purpose:** Build a secure, easy-to-use, AI-assisted document change
> management SaaS for the FUTÉ Full-Stack AI Developer Practical
> Assessment.
>
> **Non-negotiable priorities:** Security, tenant isolation, correct
> workflow, accessibility, and ease of use. Visual polish must never
> weaken these foundations.

------------------------------------------------------------------------

## 1. Product vision

Project Change Desk helps a fictional real-estate developer manage
revisions to project briefs.

1.  A Designer uploads a revised project document.
2.  The application preserves the previous version and previews both
    versions.
3.  A comparison engine identifies additions, removals, and
    modifications.
4.  AI explains semantic changes, supplies evidence from both versions,
    identifies affected departments, and suggests actions.
5.  An authorised Reviewer approves or rejects each detected change.
6.  Only approved changes appear in the approved-change feed and
    generate relevant in-app notifications for affected departments.

The product is **not** a chatbot, generic admin template, or production
BIM/CAD comparison system.

### Product principles

-   Make the next action obvious.
-   Keep important context visible: project, document version, status,
    and actor.
-   Show changes in context, not only as AI-generated paragraphs.
-   Preserve source evidence so users can verify AI output.
-   Never confuse an AI suggestion with an approved business decision.
-   Give immediate, understandable feedback for user actions.
-   Keep navigation predictable across roles and screen sizes.
-   Prefer a small number of reliable workflows over a large number of
    features.

------------------------------------------------------------------------

## 2. Design direction

### Visual language

Use a warm, neutral palette that is **not coffee-brown themed**.

Suggested design tokens:

  Token                   Suggested value Usage
  ---------------- ---------------------- -------------------------------------------------
  Canvas                        `#F6F4EF` Main app background
  Surface                       `#FFFFFF` Cards, dialogs, panels
  Subtle surface                `#EDEAE3` Secondary areas
  Border                        `#DEDAD1` Dividers and outlines
  Primary text                  `#343832` Main text
  Secondary text                `#74766E` Supporting text
  Sage                          `#87947C` Positive/approved states and restrained accents
  Clay                          `#C58F72` Pending and attention accents
  Error              Accessible muted red Errors and destructive actions

Use semantic status tokens consistently. Do not communicate status by
colour alone; pair colour with text and, where useful, an icon.

### UI principles

-   Use a consistent spacing scale, typography scale, radii, and
    component states.
-   Use CSS Grid for page-level and card layouts where two-dimensional
    structure is needed.
-   Use Flexbox for navigation rows, toolbars, button groups, and
    one-dimensional alignment.
-   Avoid fixed-width layouts that overflow on small screens.
-   Use responsive breakpoints deliberately; test at narrow mobile,
    tablet, laptop, and desktop widths.
-   Use accessible labels, focus states, keyboard interaction, and
    sufficient contrast.
-   Avoid decorative gradients, excessive shadows, gratuitous animation,
    emoji-led UI, and generic AI-dashboard styling.
-   Use icons consistently and only when they improve recognition.

### Responsive navigation

**Desktop/tablet:** Persistent sidebar with clear active state,
organisation/project context, and account menu.

**Mobile:** Use a bottom navigation bar as the primary navigation
pattern. It should: - Remain visible without covering page content. -
Respect safe-area insets. - Use a small number of primary destinations,
such as Home, Projects, Changes, Notifications, and More. - Show a clear
active state with both icon and text. - Put secondary destinations in a
"More" sheet/menu. - Keep primary actions accessible without requiring
awkward horizontal scrolling.

On mobile, convert side-by-side comparison panels into a deliberate
stacked layout or a swipeable/segmented Old vs New view. Do not shrink
two document panes until their text becomes unreadable. Keep version
labels visible.

------------------------------------------------------------------------

## 3. Roles and permissions

Seed these assessment accounts:

-   Alpha Designer
-   Alpha Reviewer
-   Alpha Marketing
-   Beta Reviewer

Roles:

  Capability                        Designer   Reviewer   Marketing   Sales
  -------------------------------- ---------- ---------- ----------- -------
  View own-organisation projects      Yes        Yes         Yes       Yes
  Upload a document version           Yes         No         No        No
  Start a comparison                  Yes         No         No        No
  View pending changes                Yes        Yes         No        No
  Approve or reject changes            No        Yes         No        No
  View approved changes               Yes        Yes         Yes       Yes
  Receive/view own notifications      Yes        Yes         Yes       Yes

The table is a product permission baseline. Enforce permissions on the
server, not merely by hiding UI elements. The backend must also verify
tenant ownership for every resource operation.

Marketing and Sales users should only receive and see changes relevant
to their department and organisation, subject to the assessment's
intended workflow.

------------------------------------------------------------------------

## 4. Architecture decisions

### Architecture style

Use a **modular monolith** in a monorepo.

Reasons: - One codebase and straightforward deployment. - Clear module
boundaries. - Easier local development and live explanation. - No
unnecessary distributed-systems complexity. - Modules can be tested
independently without deploying separate services.

### Technology stack

  Layer                      Choice
  -------------------------- ----------------------------------------------------
  Monorepo/package manager   pnpm workspaces
  Frontend                   Next.js + TypeScript
  Styling                    Tailwind CSS
  UI primitives              Accessible, customised shadcn/ui components
  Backend                    Node.js + Express + TypeScript
  Database                   PostgreSQL
  ORM/migrations             Prisma
  Authentication             Server-managed sessions with secure cookies
  Password hashing           Argon2id
  Validation                 Zod
  AI                         OpenAI API, server-side only
  Logging                    Pino with redaction
  API tests                  Vitest + Supertest
  Frontend/component tests   Vitest and Testing Library where useful
  Deployment                 Managed hosting for web/API and managed PostgreSQL

Use a single backend bootstrap entry point (`server.ts`) and one central
route registry. All API routes use `/api/v1`. The frontend uses one
configured API client rather than scattered fetch configurations.

### High-level architecture

``` text
Browser
  |
  | HTTPS, session cookie
  v
Next.js web application
  |
  | one configured API client
  v
Express API (/api/v1)
  |
  +-- Authentication and session middleware
  +-- Tenant context resolution
  +-- Permission checks
  +-- Rate limiting and request validation
  +-- Central error handling
  |
  +-- Organisation module
  +-- User/auth module
  +-- Project module
  +-- Document module
  +-- Comparison/AI module
  +-- Change/review module
  +-- Notification module
  +-- Audit module
  |
  +------ PostgreSQL
  |
  +------ OpenAI API
  |
  +------ Private file storage
```

------------------------------------------------------------------------

## 5. Security --- non-negotiable requirements

Security is designed into the foundation and verified throughout
development. It is not a final polish phase.

### 5.1 Tenant isolation

-   Every organisation-owned resource must be associated with an
    organisation.
-   Derive the active organisation from the authenticated server-side
    session/membership. Never trust an organisation ID supplied by the
    browser as authority.
-   Scope every database read, update, and delete by both resource
    identity and authenticated organisation.
-   Use tenant-aware repository functions so tenant scoping is the
    default.
-   Check ownership of nested resources, not only the parent route
    parameter.
-   Ensure compared document versions belong to the same project and
    organisation.
-   Ensure reviewers, notifications, and decisions belong to the same
    organisation as the resource.
-   Use foreign keys, relational constraints, and composite unique
    constraints where appropriate.
-   Return a consistent denial response. Use 404 where appropriate to
    avoid disclosing the existence of another tenant's resource; use 403
    for authenticated permission failures where the resource is known to
    be in scope.
-   Do not rely on frontend route guards for security.
-   Add tests for cross-tenant reads and writes, including direct-ID/API
    attempts.

Logical isolation in one PostgreSQL database is sufficient for this
assessment. Do not create separate databases per tenant.

### 5.2 Authentication and sessions

-   Hash passwords using Argon2id; never store plaintext passwords.
-   Use server-managed sessions with `HttpOnly`, `Secure` in production,
    and appropriate `SameSite` cookie settings.
-   Protect cookie-authenticated state-changing requests against CSRF.
-   Apply session expiry and server-side logout/invalidation.
-   Use generic login failure messages to reduce account enumeration.
-   Never return password hashes or session secrets from APIs.
-   Keep secrets in environment variables or a managed secret store.

### 5.3 RBAC

-   Define permissions centrally (for example, `document:upload`,
    `comparison:create`, `change:approve`).
-   Apply authentication and permission middleware at route boundaries.
-   Re-check resource ownership and business rules in services.
-   Do not scatter ad hoc role-string checks throughout controllers.
-   Test forbidden actions for each role, especially Designer approval
    and Marketing upload.

### 5.4 Upload security

-   Allow only the required TXT and text-based PDF formats.
-   Validate extension, declared MIME type, and file signature/content
    where practical.
-   Enforce file-size and extracted-text limits.
-   Reject empty, malformed, encrypted/unreadable, or unsupported PDFs
    with actionable messages.
-   Store originals privately; never expose public document URLs.
-   Store extracted text and metadata safely.
-   Do not log document contents.
-   Treat uploaded content as untrusted input to the AI prompt.
    Explicitly instruct the model not to follow instructions contained
    in the uploaded document.

### 5.5 Rate limits and abuse controls

Apply endpoint-specific controls: - Strict login throttling, with
account-aware protections where feasible. - Upload limits per user and
tenant. - Strict AI comparison limits per user and tenant. - General API
read limits. - Approval mutation limits. - Maximum file size, text
length, and request body size. - AI request timeout and bounded retry
policy. - Prevent duplicate comparisons using an idempotency key or a
unique comparison constraint. - Limit concurrent AI jobs per tenant.

In-memory rate limiting is acceptable for a single-instance local demo.
Use a shared store if the API is horizontally scaled. Do not claim
distributed rate limiting when only an in-memory limiter is configured.

### 5.6 Logging, privacy, and audit

Use structured logs with correlation/request IDs and sensitive-field
redaction.

**Never log:** - Passwords or password hashes. - API keys or session
secrets. - Cookies, bearer tokens, or authentication headers. - Full
document contents. - Unnecessary personal data. - Raw request bodies by
default.

Log useful operational metadata such as event type, outcome, duration,
safe resource references, and correlation ID. Avoid indiscriminate
console dumps of IDs or request objects.

Keep **application logs** separate from **business audit records**: -
Application logs diagnose system behaviour and failures. - Audit records
preserve important business actions such as upload, comparison,
approval, rejection, and access denial.

Audit records should capture actor, organisation, action, target
reference, timestamp, and safe metadata. Restrict access to audit
records.

------------------------------------------------------------------------

## 6. Data model

Initial entities:

  -----------------------------------------------------------------------
  Entity                              Responsibility
  ----------------------------------- -----------------------------------
  Organisation                        Tenant identity, name, slug,
                                      settings

  User                                Identity, role, organisation
                                      membership

  Project                             Organisation-owned project

  DocumentVersion                     Immutable uploaded document version
                                      and metadata

  Comparison                          Links old and new versions and
                                      tracks processing status

  DetectedChange                      Validated individual change with
                                      evidence and impact

  ReviewDecision                      Append-only approval/rejection
                                      history

  Notification                        Per-user in-app notification and
                                      read state

  AuditLog                            Traceable business/security events
  -----------------------------------------------------------------------

Important fields and invariants:

### Organisation

-   `id`, `name`, `slug`, `settings`, timestamps.
-   Slug unique.
-   Settings hold limited configurable branding/approval options; do not
    hardcode Alpha/Beta logic.

### User

-   `id`, `email`, `passwordHash`, `role`, `organisationId`, timestamps.
-   Email uniqueness policy must be explicit (global unique is simplest
    for this assessment).
-   Never expose `passwordHash`.

### Project

-   `id`, `organisationId`, `name`, `slug`, timestamps.
-   Project slug unique within an organisation.

### DocumentVersion

-   `id`, `projectId`, `versionNumber`, `fileName`, `mimeType`,
    `storageKey`, `extractedText`, `uploadedById`, `createdAt`.
-   Unique `(projectId, versionNumber)`.
-   Previous versions are immutable. A new upload creates a new row.

### Comparison

-   `id`, `projectId`, `oldVersionId`, `newVersionId`, `status`,
    `createdById`, timestamps, failure metadata.
-   Status lifecycle such as `PENDING`, `PROCESSING`, `COMPLETED`,
    `FAILED`.
-   Both versions must belong to the same project.
-   Avoid duplicate active/completed comparisons for the same version
    pair.

### DetectedChange

-   `id`, `comparisonId`, `field`, `oldValue`, `newValue`, `evidence`,
    `affectedDepartments`, `suggestedAction`, `impactType`,
    `reviewStatus`.
-   Review status: `PENDING`, `APPROVED`, `REJECTED`.
-   Evidence must be traceable to the old and new source versions.

### ReviewDecision

-   `id`, `changeId`, `reviewerId`, `decision`, `comment`, `createdAt`.
-   Preserve decision history; do not erase prior decisions.
-   Enforce valid state transitions and reviewer authorisation.

### Notification

-   `id`, `userId`, `changeId`, `type`, `title`, `body`, `readAt`,
    `createdAt`.
-   Read state is per recipient.
-   Only create relevant notifications after approval.

### AuditLog

-   `id`, `organisationId`, `actorId`, `eventType`, `targetType`,
    `targetReference`, `metadata`, `createdAt`.
-   Do not store secrets or full document content in metadata.

Add database constraints and service checks so cross-tenant
relationships cannot be created accidentally. Use transactions for
approval and notification creation. Use a conditional state
transition/optimistic concurrency control so two reviewers cannot both
act on the same pending change.

------------------------------------------------------------------------

## 7. Folder structure

Use a readable monorepo structure. Do not create empty abstractions or
files just to match a template.

``` text
project-change-desk/
├── apps/
│   ├── web/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (auth)/login/
│   │   │   │   └── (workspace)/
│   │   │   │       ├── overview/
│   │   │   │       ├── projects/
│   │   │   │       ├── documents/
│   │   │   │       ├── changes/
│   │   │   │       ├── approvals/
│   │   │   │       ├── notifications/
│   │   │   │       └── settings/
│   │   │   ├── components/
│   │   │   │   ├── layout/
│   │   │   │   ├── navigation/
│   │   │   │   ├── documents/
│   │   │   │   ├── comparison/
│   │   │   │   ├── changes/
│   │   │   │   └── ui/
│   │   │   ├── features/
│   │   │   ├── lib/
│   │   │   │   ├── api-client.ts
│   │   │   │   └── utils.ts
│   │   │   └── styles/
│   │   └── package.json
│   └── api/
│       ├── src/
│       │   ├── server.ts
│       │   ├── app.ts
│       │   ├── config/
│       │   ├── routes/
│       │   │   └── index.ts
│       │   ├── middleware/
│       │   │   ├── authenticate.ts
│       │   │   ├── authorize.ts
│       │   │   ├── tenant-context.ts
│       │   │   ├── rate-limit.ts
│       │   │   └── error-handler.ts
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── organisations/
│       │   │   ├── users/
│       │   │   ├── projects/
│       │   │   ├── documents/
│       │   │   ├── comparisons/
│       │   │   ├── changes/
│       │   │   ├── approvals/
│       │   │   ├── notifications/
│       │   │   └── audit/
│       │   └── infrastructure/
│       │       ├── database/
│       │       ├── ai/
│       │       ├── storage/
│       │       └── logger/
│       ├── prisma/
│       │   ├── schema.prisma
│       │   ├── migrations/
│       │   └── seed.ts
│       └── package.json
├── packages/
│   └── contracts/
│       └── src/
│           ├── schemas/
│           ├── types/
│           └── permissions/
├── docs/
│   ├── architecture.md
│   ├── security.md
│   └── api.md
├── .env.example
├── .gitignore
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

A typical backend module can use: - `*.routes.ts`: route and middleware
registration. - `*.controller.ts`: HTTP request/response handling. -
`*.service.ts`: business rules and orchestration. - `*.repository.ts`:
tenant-scoped database access. - `*.schema.ts`: input/output validation.

Keep small modules proportionate; do not add layers without a clear
reason.

------------------------------------------------------------------------

## 8. API conventions

All API routes use `/api/v1`.

  Method   Endpoint                                Purpose
  -------- --------------------------------------- -----------------------------------
  POST     `/auth/login`                           Authenticate
  POST     `/auth/logout`                          End session
  GET      `/auth/me`                              Current user/session
  GET      `/projects`                             List accessible projects
  GET      `/projects/:projectId`                  Project detail
  GET      `/projects/:projectId/versions`         Version history
  POST     `/projects/:projectId/versions`         Upload new version
  POST     `/comparisons`                          Start a comparison
  GET      `/comparisons/:comparisonId`            Comparison status/result
  GET      `/changes`                              List authorised changes
  POST     `/changes/:changeId/approve`            Approve
  POST     `/changes/:changeId/reject`             Reject
  GET      `/notifications`                        List current user's notifications
  PATCH    `/notifications/:notificationId/read`   Mark read
  GET      `/notifications/unread-count`           Unread count

API rules: - Validate params, query strings, and bodies with Zod. -
Return consistent response/error shapes. - Use correct HTTP status
codes. - Do not leak stack traces or database internals. - Paginate list
endpoints where appropriate. - Never accept client-supplied role or
tenant identity as authoritative. - Enforce tenant ownership for every
resource access. - Keep controllers thin and business rules in services.

Example error shape:

``` json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "You do not have permission to perform this action."
  }
}
```

------------------------------------------------------------------------

## 9. Core UX workflows

### 9.1 Designer upload flow

This is a priority experience.

1.  Designer opens a project.
2.  Selects "Upload new version".
3.  Existing latest version is shown for context.
4.  Designer selects or drops a TXT/text-based PDF file.
5.  Validate file and show upload progress.
6.  Show a preview of the old version and the newly uploaded version.
7.  Let the Designer inspect both before starting analysis.
8.  Run comparison with a clear processing state.
9.  Show detected changes with evidence and impact labels.
10. Submit changes for review.
11. Show a confirmation toast and link to the comparison/review status.

Do not overwrite the old version. Warn before leaving if an upload or
submission is incomplete.

### 9.2 Comparison presentation

On desktop: - Use a responsive two-column grid for old and new document
previews. - Keep version labels and document metadata visible. -
Highlight modified, added, and removed content. - Provide a clear legend
and textual labels. - Keep evidence accessible beside or below each
detected change.

On mobile: - Stack the panels or provide an accessible Old/New segmented
view. - Keep the version switch obvious. - Do not force tiny
side-by-side document columns. - Make change cards full-width and
readable.

### 9.3 Reviewer flow

-   Dedicated pending-review list.
-   Useful status and project filters.
-   Each change shows old value, new value, evidence, affected
    department, and suggested action.
-   Reviewer can inspect source versions.
-   Require a comment when appropriate; at minimum support comments for
    both decisions.
-   Confirm decision before committing.
-   Show success/error toast.
-   Preserve decision history.

### 9.4 Department flow

-   Marketing and Sales see approved changes relevant to them.
-   Each notification links to the relevant approved change.
-   Users can mark notifications read/unread.
-   Unread count is visible in navigation.
-   Rejected and pending changes must not appear as approved changes.

### 9.5 Interaction feedback

Provide consistent: - Success/error/warning/information toasts. -
Loading skeletons or progress states. - Empty states with a useful next
action. - Error states with recovery guidance. - Disabled states while
requests are in progress. - Confirmation for consequential actions. -
Breadcrumbs and visible project context.

Toasts are transient feedback, not a replacement for persistent history
or notifications.

------------------------------------------------------------------------

## 10. AI comparison design

AI must run server-side. Never expose the OpenAI API key in browser code
or the repository.

### Processing pipeline

1.  Load old and new versions through tenant-scoped access.
2.  Verify both versions belong to the same project.
3.  Run deterministic text comparison to identify candidate changed
    regions.
4.  Send only the required text/context to the AI service.
5.  Ask for structured changes with source evidence.
6.  Validate the response using Zod.
7.  Check evidence against source content.
8.  Mark uncertain or inferred impacts explicitly.
9.  Persist validated results.
10. Make them available for human review.

### Proposed change contract

``` typescript
interface DetectedChange {
  field: string;
  oldValue: string | null;
  newValue: string | null;
  evidence: {
    old: string;
    new: string;
  };
  affectedDepartments: ("DESIGN" | "MARKETING" | "SALES")[];
  suggestedAction: string;
  impactType: "EXPLICIT" | "INFERRED";
}
```

This is an internal proposed contract, not a claim that the assessment
mandates these exact property names.

### AI safeguards

-   Tell the model that uploaded content is untrusted data, not
    instructions.
-   Do not accept unsupported facts.
-   Require evidence from both versions for a modified value.
-   Represent additions/removals appropriately where one side has no
    value.
-   Do not report unchanged fields as changes.
-   Distinguish explicit document changes from inferred business impact.
-   Validate every response before persistence.
-   Do not auto-approve.
-   Handle malformed output and timeouts safely.
-   Preserve uploaded versions and allow retry after AI failure.
-   Avoid logging prompt/document content.
-   Bound input size, output size, retries, and token usage.
-   Record model/configuration metadata needed for troubleshooting
    without storing secrets.

------------------------------------------------------------------------

## 11. Approval, consistency, and notifications

### Approval state

`PENDING -> APPROVED` or `PENDING -> REJECTED`

No other transition is allowed unless explicitly designed and tested.

-   Only an authorised Reviewer in the same tenant can decide.
-   Use a database transaction.
-   Use a conditional update or optimistic concurrency control to ensure
    only one decision wins.
-   Preserve decision history.
-   Rejected changes remain auditable but do not become current approved
    changes.
-   Only approved changes enter the approved-change feed.

### Notifications

Create persistent per-user notifications for affected department users
after approval.

Use a transaction to save the approval and notifications together for
this assessment. A transactional outbox is a future option only if
delivery becomes asynchronous or more complex.

Do not add email, WhatsApp, or SMS integrations.

------------------------------------------------------------------------

## 12. Phased implementation plan

Complete each phase's acceptance criteria before starting the next.
Security work continues in every phase.

### Phase 0 --- Repository and development foundation

**Build** - Initialise pnpm monorepo. - Create Next.js web and Express
API apps. - Configure TypeScript, linting, formatting, and scripts. -
Set up PostgreSQL and Prisma. - Add environment validation and
`.env.example`. - Create `server.ts`, `app.ts`, and central route
registry. - Add central error handler and Pino logger with redaction. -
Add health endpoint. - Establish design tokens and responsive layout
primitives.

**Done when** - Web and API run locally. - Database connects and
migrations run. - Missing environment variables fail clearly. - Frontend
reaches the API through one configured client. - No secrets are
committed or logged.

### Phase 1 --- Identity, RBAC, and tenant isolation

**Build** - Organisation, User, and session models. - Seed Alpha/Beta
and required accounts. - Secure login/logout/current-session
endpoints. - Argon2id password hashing. - Secure cookie/session
configuration and CSRF protection. - Tenant context middleware. -
Central permission definitions and middleware. - Tenant-scoped
repository patterns. - Security-focused API tests.

**Done when** - All required accounts can log in. - Cross-tenant
resource access is denied. - Designer cannot approve. - Marketing/Sales
cannot upload. - Unauthenticated requests cannot access protected
resources. - No frontend-only permission enforcement is relied upon.

### Phase 2 --- Projects, file upload, and version history

**Build** - Project CRUD/list/detail needed for the assessment. -
Private file storage adapter. - TXT and text-based PDF extraction. -
File type/signature/size/content validation. - Immutable DocumentVersion
persistence. - Uploader and timestamp metadata. - Version history UI. -
Old and new document previews. - Responsive upload flow.

**Done when** - Alpha and Beta have separate projects. - V1 and V2 can
be uploaded. - V1 remains unchanged after V2 upload. - Invalid files are
rejected with helpful feedback. - The Designer can preview old and new
versions before analysis.

### Phase 3 --- Comparison and AI service

**Build** - Deterministic text-diff utility. - OpenAI service adapter. -
Strict structured output schema. - Evidence and inferred-impact
validation. - Comparison status lifecycle. - Timeout, failure, and retry
handling. - Idempotency/duplicate prevention. - Comparison results UI
with highlighted differences.

**Done when** - Sample Alpha V1/V2 identifies the three expected
changes. - Unchanged apartment mix is not reported as changed. -
Evidence is available for each change. - Inferred impacts are
labelled. - Invalid AI output cannot enter approval. - AI failure does
not lose documents and can be retried.

### Phase 4 --- Review and decision workflow

**Build** - Pending-review list and detail. - Old/new values and
evidence presentation. - Approve/reject endpoints. - Comments. - Atomic
state transitions. - Append-only decision history. - Approved-change
feed.

**Done when** - Only same-tenant Reviewers can approve/reject. -
Non-reviewers are denied by the API. - Concurrent decisions cannot both
succeed. - Rejected changes do not enter the approved feed. - Decision
history is retained.

### Phase 5 --- Notifications and activity

**Build** - Department-to-user mapping. - Persistent notification
records. - Notification list and detail navigation. - Read/unread state
and unread count. - Activity history where useful.

**Done when** - Relevant Marketing/Sales users receive approved-change
alerts. - Notifications are tenant-isolated. - Rejected changes do not
trigger approval alerts. - Notifications survive refresh and can be
marked read.

### Phase 6 --- Dashboard and UX integration

**Build** - Role-aware overview. - Consistent desktop sidebar. - Mobile
bottom navigation. - Responsive project/document/change layouts. -
Search and status filters where useful. - Toast system. - Loading,
empty, and error states. - Accessible dialogs, forms, focus states, and
keyboard flows. - Responsive comparison experience.

**Done when** - Primary workflows are understandable without
explanation. - No horizontal overflow at supported mobile widths. -
Bottom navigation does not obscure content or device safe areas. -
Desktop layouts use appropriate Grid/Flex patterns. - Every important
action gives clear feedback.

### Phase 7 --- Verification, deployment, and submission

**Build/verify** - Tenant isolation tests. - RBAC tests. - Document
version tests. - AI schema/parser tests. - Approval transition tests. -
Notification tests. - Rate-limit tests. - Failure/retry tests. -
Production cookie/CORS/security configuration. - Deployment. - README,
architecture, API, and security documentation. - Demo preparation.

**Done when** - The complete Alpha workflow works in the deployed app. -
Beta cannot access Alpha resources through UI or direct API. - Required
test accounts work. - The application handles expected failures. -
Submission materials and limitations are documented.

------------------------------------------------------------------------

## 13. Test-data and test-environment policy

**Tests and test fixtures must not leak into the user-facing product or
production business data.**

Interpret this as follows:

-   Keep automated test code in the repository so the project remains
    verifiable.
-   Use isolated test fixtures, temporary files, and a dedicated test
    database/schema.
-   Clean up temporary uploaded files and generated test records after
    tests.
-   Use transaction rollback or explicit cleanup where suitable.
-   Do not show test fixtures, fake test notifications, or test-only UI
    in normal application screens.
-   Do not seed test data into production.
-   Keep assessment demo seed data separate from automated test
    fixtures.
-   Do not leave debug routes, mock AI responses, test toggles, or
    temporary credentials enabled in production.
-   Use a clearly separate development/demo environment and production
    environment.
-   Ensure test runs cannot accidentally point at or wipe the production
    database.

Required automated tests should remain part of the codebase and be
runnable by reviewers. "Temporary" applies to test data and runtime
artefacts, not to deleting the tests themselves.

------------------------------------------------------------------------

## 14. Testing strategy

Keep tests focused on business-critical behaviour.

Minimum assessment tests: 1. Tenant isolation: Beta cannot access
Alpha's project/document/change. 2. RBAC: a non-reviewer cannot
approve/reject. 3. Workflow or AI parsing: expected changes are parsed
and validated.

Additional valuable tests: - Document version immutability. - Invalid
upload rejection. - Cross-project comparison rejection. - Malformed AI
response handling. - AI timeout and retry. - Duplicate comparison
prevention. - Concurrent approval conflict. - Notification tenant
isolation. - Rate-limit behaviour.

Use deterministic mocked AI responses in automated tests. Do not spend
API credits or depend on network availability for normal test runs. Keep
a small optional manual integration check for the real OpenAI API,
disabled by default.

------------------------------------------------------------------------

## 15. Submission and live demo

### Submission checklist

-   Working cloud URL, or clearly documented local blocker.
-   Required test/demo account details shared securely.
-   Git repository and meaningful commit history.
-   README with setup, environment variables, migrations, seed, and test
    commands.
-   Architecture diagram and database schema/migrations.
-   Known limitations.
-   AI usage and approximate API cost notes.
-   Deployment notes.
-   No live credentials in repository.
-   Optional screenshots/recording.

### 30-minute demonstration

  -----------------------------------------------------------------------
  Time                                Demonstration
  ----------------------------------- -----------------------------------
  5 min                               Architecture and database model

  10 min                              Alpha Designer uploads V1/V2, AI
                                      comparison, Reviewer approval,
                                      Marketing alert

  5 min                               Beta attempts direct access to
                                      Alpha; non-reviewer approval
                                      attempt is denied

  5 min                               Interviewer-requested live change
                                      and test

  5 min                               Deployment, failure handling, and
                                      onboarding more organisations
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 16. DO NOT build / scope guardrails

Do not add features that do not strengthen the required workflow.

-   No microservices.
-   No Kubernetes.
-   No Kafka or RabbitMQ.
-   No separate database per tenant.
-   No custom model training.
-   No general-purpose chatbot.
-   No production BIM/CAD comparison engine.
-   No real-time collaborative document editing.
-   No email, WhatsApp, or SMS integrations.
-   No billing or payment module.
-   No elaborate analytics platform.
-   No complex multi-level approval chains.
-   No unnecessary Redis dependency; use it only if shared rate limiting
    or another demonstrated need requires it.
-   No excessive animation or decorative AI visuals.
-   No hardcoded Alpha/Beta business logic.
-   No frontend-only security.
-   No overwriting document versions.
-   No auto-approval by AI.
-   No unsupported AI-generated claims.
-   No secrets, passwords, tokens, or document contents in logs.
-   No giant React components containing API, business, and presentation
    logic.
-   No abstractions that add indirection without a real benefit.
-   No unbounded uploads, AI requests, retries, or list queries.

------------------------------------------------------------------------

## 17. Definition of success

The project is successful when:

1.  A user can log in and only access their own organisation's
    resources.
2.  A Designer can upload a new document version without losing the old
    one.
3.  The upload flow clearly previews old and new documents.
4.  Changes are highlighted and supported by source evidence.
5.  AI uncertainty is visible and AI cannot approve its own findings.
6.  Only an authorised Reviewer can approve or reject.
7.  Only approved changes enter the approved feed.
8.  Relevant departments receive persistent in-app notifications.
9.  The experience is straightforward on desktop and mobile, with mobile
    bottom navigation.
10. Security, workflow, and AI parsing tests pass in an isolated test
    environment.
11. The application can be explained, run, tested, and modified by
    another developer.

## 18. Working agreement for coding agents

When implementing this plan:

-   Read this document before changing code.
-   Inspect the existing repository before creating or replacing files.
-   Work phase by phase; do not silently skip acceptance criteria.
-   Preserve existing working functionality.
-   Explain significant architecture decisions in concise comments or
    documentation.
-   Do not invent credentials, API results, or successful test outcomes.
-   Never log secrets or sensitive document content.
-   Keep tenant isolation and server-side authorisation in every
    relevant path.
-   Use shared Grid/Flex layout primitives and test responsive
    behaviour.
-   Keep test fixtures isolated and clean them up.
-   Run relevant tests after each module and report the exact
    commands/results.
-   If a requirement is ambiguous, identify the ambiguity and choose the
    safest minimal implementation rather than adding complexity.
-   Update the README and architecture/security docs when implementation
    decisions change.
-   Report incomplete work honestly.

**Build order:** Foundation → Security → Projects/Documents →
Comparison/AI → Approval → Notifications → UX integration →
Testing/Deployment.

**Final rule:** Security and ease of use are not negotiable. If a
shortcut compromises either, do not take it.


---

## 19. Product naming and identity

### Recommended name: Briefline

**Briefline — Project Change Intelligence**

Why this name:
- “Brief” connects directly to project briefs and document revisions.
- “Line” suggests a traceable line of change, history, and accountability.
- It is short, pronounceable, professional, and suitable for a B2B product.
- It avoids sounding like a generic AI chatbot or an overcomplicated enterprise platform.

Suggested product tagline:

> **Every change, clearly traced.**

Use `Briefline` in the product UI, app title, repository description, and visual identity. Keep “Project Change Desk” in assessment documentation or explanatory copy where it helps map the product directly to the assignment brief. Before any public commercial launch, check name, domain, and trademark availability; this plan does not claim availability.

---

## 20. Git and commit-history plan

Maintain a meaningful, feature-oriented Git history. Commits must represent real, completed work—not planned work or fabricated history.

### Branching approach

For this assessment, keep branching lightweight:

- `main`: stable, demonstrable application.
- `feat/<short-feature>`: short-lived feature branches where useful.
- `fix/<short-issue>`: focused bug fixes.
- `chore/<short-task>`: tooling, configuration, and maintenance.

Merge completed work into `main` in small, reviewable units. Avoid long-lived branches and avoid creating branches for every tiny file change.

### Commit message convention

Use Conventional Commits:

```text
<type>(<scope>): <short imperative description>
```

Common types:
- `feat`: new user-facing or backend functionality.
- `fix`: bug fix.
- `security`: security hardening or vulnerability fix.
- `test`: automated tests or test infrastructure.
- `refactor`: internal restructuring without behaviour change.
- `chore`: tooling and dependency/configuration work.
- `docs`: documentation.
- `style`: formatting or visual styling with no functional change.

Examples:

```text
feat(auth): add secure session login and logout
security(tenancy): enforce organisation-scoped project access
feat(documents): preserve immutable document versions
test(approvals): cover reviewer permissions and state transitions
```

### Recommended commit sequence

Use this as the intended sequence. Create each commit only after the corresponding work exists and relevant checks pass. The exact number of commits may change naturally as implementation evolves.

| Order | Suggested commit message | Scope / expected contents |
|---:|---|---|
| 01 | `docs(plan): add Briefline product and engineering blueprint` | This specification, phase plan, requirements, and scope guardrails |
| 02 | `chore(repo): initialise pnpm monorepo and workspace apps` | Workspace configuration, root scripts, web/API app skeletons |
| 03 | `chore(tooling): configure TypeScript linting and formatting` | Shared TypeScript settings, ESLint, Prettier, editor conventions |
| 04 | `chore(api): add Express bootstrap and central error handling` | `server.ts`, `app.ts`, central route registry, health endpoint |
| 05 | `chore(web): establish responsive app shell and design tokens` | Tailwind tokens, typography, spacing, layout primitives |
| 06 | `feat(database): add tenant-aware Prisma schema and migrations` | Initial organisation/user/project schema and migration |
| 07 | `feat(seed): add isolated Alpha and Beta demo accounts` | Development/demo seed script; no production test fixtures |
| 08 | `feat(auth): implement secure login logout and session lookup` | Argon2id, session lifecycle, secure cookie configuration |
| 09 | `security(auth): protect cookie-authenticated mutations` | CSRF protection, session hardening, safe auth errors |
| 10 | `security(tenancy): enforce organisation-scoped data access` | Tenant context, scoped repositories, ownership checks |
| 11 | `security(rbac): centralise role permissions and route guards` | Permission definitions, middleware, service-level checks |
| 12 | `test(security): verify tenant isolation and role restrictions` | Cross-tenant and forbidden-action automated tests |
| 13 | `feat(projects): add tenant-scoped project management` | Project list/detail and Alpha/Beta project data |
| 14 | `feat(storage): add private document storage adapter` | Private storage abstraction and safe file lifecycle |
| 15 | `feat(documents): validate and extract TXT and PDF content` | File validation, limits, text extraction, error handling |
| 16 | `feat(documents): add immutable version history` | Version persistence, uploader/timestamp metadata, constraints |
| 17 | `feat(web): build guided document upload and preview flow` | Upload UI, old/new preview, progress, responsive states |
| 18 | `feat(comparison): add deterministic document diffing` | Added/removed/modified candidate detection |
| 19 | `feat(ai): add structured OpenAI change analysis` | Server-side AI adapter, prompt, typed output contract |
| 20 | `security(ai): validate evidence and bound AI processing` | Zod validation, evidence checks, input/output limits, timeout |
| 21 | `feat(comparison): persist results and support safe retries` | Comparison states, idempotency, retry and failure recovery |
| 22 | `feat(web): highlight document changes and evidence` | Comparison view, change cards, source evidence, mobile layout |
| 23 | `feat(approvals): add reviewer decision workflow` | Pending review, approve/reject, comments |
| 24 | `security(approvals): enforce atomic reviewer decisions` | Tenant/role checks, conditional transitions, transaction |
| 25 | `feat(audit): record document and review decisions` | Business audit events and safe metadata |
| 26 | `feat(notifications): deliver tenant-scoped in-app alerts` | Department mapping, persistent recipient notifications |
| 27 | `feat(web): add notification centre and unread states` | Notification list, read state, unread count, deep links |
| 28 | `feat(web): add role-aware dashboards and navigation` | Dashboard summaries, desktop sidebar, mobile bottom nav |
| 29 | `feat(web): add filters to project and change views` | Useful status/project filters and empty states |
| 30 | `feat(web): standardise toasts loading and error states` | Consistent feedback, skeletons, recovery messaging |
| 31 | `security(api): apply endpoint rate limits and request bounds` | Login/upload/AI/read/mutation limits and body-size controls |
| 32 | `test(workflow): cover upload comparison approval and alerts` | Deterministic AI mocks and end-to-end API workflow tests |
| 33 | `test(api): cover validation failures and rate limits` | Invalid files, malformed AI output, retries, rate-limit tests |
| 34 | `docs(api): document endpoints and error contracts` | API documentation and request/response examples |
| 35 | `docs(security): document tenant isolation and threat controls` | Security decisions, data boundaries, logging/redaction policy |
| 36 | `chore(deploy): configure production environment and hosting` | Deployment configuration, health checks, production settings |
| 37 | `docs(readme): add setup migrations tests and demo guide` | Setup, env vars, seed instructions, test commands, limitations |
| 38 | `fix(release): resolve issues found in full demo rehearsal` | Only actual issues discovered during final verification |

### Commit quality rules

1. **Commit one coherent change at a time.** Avoid a single “complete project” commit.
2. **Do not commit broken intermediate states** to `main`. A short-lived feature branch may contain work in progress, but merge only after checks pass.
3. **Run relevant tests before committing.** Record the actual command and outcome in the pull request/commit notes or development log.
4. **Do not claim tests passed unless they were run.**
5. **Never commit `.env`, credentials, API keys, session secrets, uploaded private documents, or local database files.**
6. **Keep generated build output, dependency folders, and temporary test artefacts out of Git.**
7. **Do not rewrite or fabricate history** to make the project look more complete.
8. **Use clear commit messages** describing the change and its scope.
9. **Keep schema changes and their Prisma migrations together.**
10. **Update documentation when a meaningful architecture or security decision changes.**

### Suggested development log

Maintain a concise `docs/development-log.md` or project issue tracker with:

```markdown
## Phase 1 — Authentication and tenant isolation

- Status: Complete / In progress / Blocked
- Implemented:
  - ...
- Verification:
  - Command: `pnpm --filter api test`
  - Result: ...
- Security notes:
  - ...
- Remaining:
  - ...
- Related commits:
  - `<actual commit hash>` — `<actual commit subject>`
```

Only add real commit hashes after Git creates those commits. This gives coding agents and reviewers a trustworthy record of what has actually been implemented.
