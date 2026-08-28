# 14 — Project Decisions Log

Running log of decisions/assumptions made during planning, so future contributors (including
future-you) know *why*, not just *what*. Append new entries at the top; never delete history.

---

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
