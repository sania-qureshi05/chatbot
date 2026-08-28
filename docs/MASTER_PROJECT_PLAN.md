# MASTER PROJECT PLAN — Restaurant Management System

This is the source of truth for the project: a summary of every decision, pointing to the detail
doc for each. Read this first; open the linked doc when you need the full specification.

**Design choice on this document itself:** rather than duplicating the full content of all 13
other docs into one giant file (which would immediately drift out of sync the first time any one
doc is updated), this master plan summarizes each area and links out. Treat the linked docs as
the actual source of truth for their subject; treat this file as the map.

---

## 1. Product Overview
A real, usable Restaurant Management System for a single restaurant — tables, POS, kitchen
display, billing, payments, inventory (with recipe-driven auto-deduction), suppliers/purchases,
expenses, customers, staff, reservations, reports, and **Zomato/Swiggy order aggregation as a
Must Have**. Inspired by the functionality of systems like Petpooja; own architecture, UI, and
implementation. → `01-project-plan.md`

## 2. Requirements
Full feature hierarchy across every module (Dashboard, Tables, POS, Kitchen, Menu, Inventory,
Suppliers, Purchases, Expenses, Customers, Staff, Reservations, Reports, Settings, Audit Log,
Online/Aggregator Orders), each feature tagged Must/Should/Future with purpose, inputs, outputs,
and dependencies. → `02-requirements.md`

## 3. Roles
Five roles — Owner, Manager, Cashier, Waiter, Kitchen — with a full RBAC matrix, enforced
server-side on every route, never trusted from the client. → `03-user-roles.md`

## 4. Architecture
Next.js (App Router) + TypeScript + Tailwind/shadcn/ui, Prisma + PostgreSQL, one monolith — no
microservices, no queue, no GraphQL, polling instead of WebSockets for MVP. Auth/authorization
flow, order flow, payment flow, kitchen flow, inventory flow, reporting flow, and the
Zomato/Swiggy aggregator ingestion flow (webhook → idempotent order creation → same state machine
as POS orders → status sync back to the platform). → `04-system-architecture.md`

## 5. Database — Architecture
24+ entities, why each relationship exists, soft-deletion strategy (reference data soft-deleted,
financial/audit records never deleted at all — only status-changed), and the ER diagram.
→ `05-database-architecture.md`

## 6. Database — Schema
Full Prisma-style schema: every model, field, type, relation, index, and constraint — including
`OrderSource`, `Order.externalOrderId`/`externalRaw`, and `ChannelMenuMapping` for aggregator
support. Money is `Decimal`, never `Float`. → `06-database-schema.md`

## 7. Business Logic (state machines)
- **Order:** `NEW → CONFIRMED → PREPARING → READY → SERVED → COMPLETED`, plus `CANCELLED` and
  `HELD` as explicit off-ramps.
- **Table:** `AVAILABLE → OCCUPIED → BILLING → AVAILABLE`.
- **Payment:** `PENDING → PARTIALLY_PAID/PAID`, plus `FAILED`/`REFUNDED`.
- Aggregator orders (Zomato/Swiggy) run through the *same* Order state machine, tagged by
  `source` — no parallel/duplicate logic.
Full detail embedded in `04-system-architecture.md` and `06-database-schema.md`; enforcement
tested per `12-testing-strategy.md`.

## 8. User Journeys
Waiter, Cashier, Kitchen, Owner, Manager, and Aggregator (Zomato/Swiggy) flows, plus Reservation
flow and explicit permission-boundary flows (what happens when a role tries something it
shouldn't). → `09-user-flows.md`

## 9. Page Map
29 pages across Auth, Main, Operations, Menu Management, Inventory, Business, and Analytics &
Settings — each with route, purpose, roles, components, actions, and the API/DB it touches. POS,
Kitchen Display, Tables, and Dashboard get expanded layout/interaction detail since they're the
screens that most define the product's actual UX. → `08-page-specifications.md`

## 10. UI/UX & Design System
Colors (including a full status-color mapping used identically everywhere), typography scale,
core components, universal page states (loading/empty/error/permission-denied), responsive rules
per breakpoint, role-aware navigation architecture, and the new channel-badge system for
Zomato/Swiggy orders. Kitchen Display is the one deliberately dark-themed screen, for kitchen
ergonomics. → `07-ui-ux-system.md`

**Visual mockups (Phase 10 of the original brief):** not yet produced. Every page's *specification*
exists (`08`); rendered visual mockups for the highest-value screens (Dashboard, POS, Kitchen
Display, Tables, Menu, Inventory, Reports, Login) are a natural next step, built on the design
tokens in `07` — flag if you want these generated next.

## 11. API Architecture
Every module's endpoints, methods, role requirements, and validation, with full request/response
detail for the non-standard business-logic-heavy operations (orders, payments, kitchen,
inventory, reports) and a documented standard-CRUD pattern for the reference-data modules.
Includes the aggregator webhook endpoints (`/api/webhooks/zomato`, `/api/webhooks/swiggy`).
→ `10-api-architecture.md`

## 12. Development Roadmap
20 milestones plus **Milestone 9.5 (Zomato/Swiggy — Must Have)**, which starts its non-engineering
dependency (partner approval) in parallel with Milestone 1, since that approval timeline is
outside engineering's control and is the actual critical path for that milestone.
→ `11-development-roadmap.md`

## 13. Testing
Unit tests (calculations, state machines, RBAC, webhook idempotency), integration tests (real DB,
full service flows), E2E tests (critical path: Login → Table → Order → Kitchen → Ready → Bill →
Payment → Close Table, plus the aggregator flow), explicit permission-denial tests per role, and a
separate contract-test suite against Zomato/Swiggy sandbox credentials. → `12-testing-strategy.md`

## 14. Security
Auth/session handling, server-side authorization on every route, input validation, SQL
injection/XSS/CSRF protection, rate limiting on auth endpoints, webhook signature validation,
audit logging on every sensitive write, and secrets management — folded into
`13-deployment-plan.md` (Security Plan section) rather than a separate file, since it's tightly
coupled to how the app is actually deployed and configured.

## 15. Deployment
Dev → staging → production pipeline; Vercel + a managed serverless Postgres (e.g. Neon/Supabase)
as the practical, low-cost starting stack for a Next.js monolith; migrations run as a required
deploy step; env var / secrets handling, including the Zomato/Swiggy partner credentials.
→ `13-deployment-plan.md`

## 16. Backup & Recovery
Daily automated backups via the managed DB provider, point-in-time recovery, a documented
paper-fallback procedure for internet outages (not a full offline-first rebuild, per the brief's
own "don't over-engineer" instruction), and explicit handling for failed payments (never
auto-marked complete). → `13-deployment-plan.md`

## 17. Decisions Log
Every material assumption/decision made during planning, with rationale, kept as a running log
rather than buried in individual docs' prose. → `14-project-decisions.md`

## 18. Future Roadmap (explicitly not built now)
Own branded online-ordering site (distinct from accepting Zomato/Swiggy orders, which is now
in-scope), multi-restaurant/multi-branch support, loyalty/rewards program, SMS/WhatsApp
notifications, full offline-first architecture, native mobile apps. → `01-project-plan.md`
(Future section)

---

## Repository Assessment (Phase 0 — recap)

Repository was confirmed empty at project start: no framework, dependencies, DB config, or
existing pages. Nothing to reconcile — building fresh per the stack in `04-system-architecture.md`.

## Recommended First Milestone

**Milestone 1 — Project Setup**, per `11-development-roadmap.md`: Next.js + TypeScript + Tailwind
+ shadcn/ui scaffold, Prisma + local Postgres, folder structure, lint/format config.
Simultaneously — since it's now Must Have and has an external lead time outside engineering's
control — **start the Zomato/Swiggy partner-application process in parallel**, per Milestone 9.5's
non-engineering dependency note, so approval isn't the thing blocking launch after everything else
is ready.

## What's Still Open

- Rendered visual mockups for the core screens (design tokens exist in `07`; mockups don't yet).
- A decision on direct dual-platform partner integration vs. an order-hub middleware provider for
  Zomato/Swiggy (`04-system-architecture.md` lays out both paths; this is a business/cost decision
  as much as a technical one).
- Implementation has not started — this master plan and its linked docs are the complete planning
  deliverable called for in the original brief's Phase 26; the next step is your call to proceed
  into Milestone 1, or to build the visual mockups first.
