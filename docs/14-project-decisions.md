# 14 — Project Decisions Log

Running log of decisions/assumptions made during planning, so future contributors (including
future-you) know *why*, not just *what*. Append new entries at the top; never delete history.

---

### 2026-08-28 — Milestone 1 complete: project scaffold, Prisma 7 driver-adapter setup
- **RMS app lives in `rms/` subdirectory**, not repo root. This repository (`sania-qureshi05/chatbot`)
  already contains an unrelated Python lead-capture chatbot demo (`agent.py`, `main.py`,
  `knowledge_base.json`, `requirements.txt`, root `README.md`). Rather than deleting that project or
  colliding with it, the RMS build is fully contained under `rms/` — its own `package.json`,
  `node_modules`, `.next`, etc. All paths in this and future decisions are relative to `rms/` unless
  stated otherwise.
- **Auth library choice deferred to Milestone 2** per the kickoff brief's own instruction — not yet
  decided; will be logged when M2 starts.
- **Prisma 7, not 6** — `pnpm add prisma`/`@prisma/client` resolved to the `latest` dist-tag, which is
  currently `8.0.0-rc.12` (a release candidate). Pinned both packages to `7.10.0`, the last stable
  (non-RC) release, since a production restaurant system shouldn't run on an RC ORM.
- **Prisma 7 requires an explicit driver adapter** — the new `prisma-client` generator (replacing the
  old `prisma-client-js` generator) no longer bundles a query engine binary; `PrismaClient` must be
  constructed with a driver adapter. Installed `pg` + `@prisma/adapter-pg` and wired them in
  `lib/prisma.ts` (a singleton, dev-mode-safe per Next.js hot-reload convention). This is a real
  architectural shift from the Prisma 5/6 assumptions implicit in `06-database-schema.md`'s generic
  "Prisma schema syntax" framing — the schema/model shape documented there is unaffected, only the
  client construction code differs.
  Generator block: `provider = "prisma-client"`, `output = "../lib/generated/prisma"` (gitignored,
  regenerated via `pnpm db:generate` / on `prisma migrate dev`).
  Prisma 7 also introduces `prisma7.config.ts` (replacing the `datasource.url` env-only pattern) for
  the CLI's own datasource/migration-path config — kept as generated, untouched beyond what
  `prisma init` produced.
- **Local Postgres for `docker compose up`** — `docker-compose.yml` (in `rms/`) runs `postgres:16-alpine`
  with a fixed `rms`/`rms`/`rms` user/password/db, matching `.env.example`. (Docker itself wasn't
  available inside this build sandbox — the equivalent locally-installed PostgreSQL 16 package was
  used to verify connectivity and run `prisma migrate dev`/`prisma generate` instead; the
  docker-compose path is what real dev/CI environments should use and is untested by that substitution
  beyond "the connection string and schema work against Postgres 16.")
- **No first migration file exists yet** — M1's Prisma schema has no models (by design — see
  `11-development-roadmap.md` M1: "empty Prisma schema, first migration (no models yet)"), and Prisma
  does not generate an empty migration folder when there is no schema diff to apply. `prisma migrate
  dev --name init` ran successfully and reported "Already in sync." The actual first real migration
  will be created in Milestone 3 once models exist.
- **Package manager: pnpm**, per the kickoff brief's own `pnpm lint && pnpm typecheck && pnpm test`
  instruction. Added `format`, `format:check`, `typecheck`, `db:generate`, `db:migrate`, `db:seed`
  npm scripts; `test` will be added once Vitest is introduced (Milestone 2, per
  `12-testing-strategy.md`'s unit-test requirements for that milestone).
- **Prettier added** on top of the `create-next-app` ESLint scaffold (`eslint-config-prettier` to
  avoid rule conflicts), since the kickoff brief's per-milestone checklist assumes formatting is
  enforced from the start.
- **Kept Prisma's auto-generated AI-agent skill docs** (`.agents/skills/`, `.claude/skills/`,
  `.windsurf/skills/`, `skills-lock.json`) that `prisma init` installs by default in Prisma 7 —
  official Prisma-authored reference material for Prisma CLI/Client usage, harmless to keep, useful
  for later milestones. Excluded from Prettier via `.prettierignore` since they're vendored, not
  authored here.
- **Font: Inter** (via `next/font/google`), per `07-ui-ux-system.md`'s typography spec, replacing
  `create-next-app`'s default Geist/Geist Mono.

### 2026-08-29 — Zomato/Swiggy order aggregation moved from Future to Should Have
Reviewed a UI reference (dashboard/POS/KDS/tables mockup) alongside a request to support
delivery-aggregator orders. Confirmed current integration reality: neither platform offers a
fully open self-serve API — access requires either (a) becoming an approved POS partner on each
platform directly, or (b) onboarding through an order-hub middleware provider that normalizes
multiple aggregators into one feed. Chose to architect for this now (Order.source,
externalOrderId, ChannelMenuMapping, webhook flow) even though going live has an external,
non-engineering dependency (partner approval lead time) — see `01-project-plan.md`,
`02-requirements.md`, `04-system-architecture.md`, `06-database-schema.md`.

---

### 2026-08-29 — Repository confirmed greenfield
No existing code, config, or dependencies found. Starting from a clean Next.js + TypeScript +
Prisma + PostgreSQL project as specified in the kickoff brief. No legacy decisions to reconcile.

### 2026-08-29 — Monolith over microservices
One Next.js app (frontend + API routes), one PostgreSQL database. Explicitly rejected
microservices, a message queue, and GraphQL for MVP — none are justified by single-restaurant
scale, and each would add operational overhead with no corresponding benefit right now.

### 2026-08-29 — Real-time via polling, not WebSockets, for MVP
Kitchen Display and Table status will poll on a short interval (3–5s) rather than push over
WebSockets/SSE. Revisit only if polling proves too slow/expensive in practice — documented as a
Should-Have upgrade path, not built speculatively now.

### 2026-08-29 — Roles as a fixed enum, not a dynamic permissions table
Five fixed roles (Owner, Manager, Cashier, Waiter, Kitchen) for MVP rather than a fully
configurable RBAC/permissions system. Matches actual restaurant staffing structure and avoids
building admin UI for a permissions system nobody asked for. `User.role` references a `RoleName`
enum; can evolve to a join table later without breaking the schema shape.

### 2026-08-29 — Every entity scoped by `restaurantId` despite single-restaurant MVP
Chosen so that multi-branch support (explicitly a Future item) is a filtering change later, not a
schema rewrite, without adding any actual multi-tenant complexity now.

### 2026-08-29 — Order/Payment/InventoryTransaction/AuditLog are never hard-deleted
Financial and audit records must remain intact for reporting integrity and accountability.
"Deletion" of an order is modeled as a status change (`CANCELLED`/`REFUNDED`), never a row removal.

### 2026-08-29 — Money stored as `Decimal`, not `Float`
Avoids floating-point currency rounding bugs in tax/discount/total calculations, per the brief's
explicit warning.

### 2026-08-29 — Planning docs delivered in batches, not all 26 phases at once
Phases 0–5 (repo assessment, product definition, feature map, RBAC, architecture, database) were
built first as the foundation everything else depends on. UI/UX specs, page-by-page mockups, API
architecture, roadmap, testing, security, and deployment docs are queued next rather than produced
speculatively in the same pass — each of those is large enough to deserve its own review checkpoint.
