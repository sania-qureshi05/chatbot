# 11 — Development Roadmap

Milestone-by-milestone, per the brief's Phase 20 pipeline: Requirement → Architecture → Database →
UI Design → API Design → Implementation → Unit Test → Integration Test → Manual Test → Bug Fix →
Review → Next Feature. No milestone starts implementation before its relevant docs (this set)
exist for that slice.

---

## Milestone 1 — Project Setup
- **Objective:** Working skeleton app, deployable, with nothing business-specific yet.
- **Dependencies:** None.
- **Tasks:** Init Next.js (TS, App Router) + Tailwind + shadcn/ui; init Prisma + local Postgres;
  base folder structure (`18` in master doc); lint/format config; env var scaffolding.
- **Files:** whole project scaffold.
- **DB changes:** empty Prisma schema, first migration (no models yet).
- **UI changes:** blank shell layout only.
- **API changes:** none.
- **Testing:** app boots, `next build` succeeds, DB connects.
- **Definition of Done:** `npm run dev` serves a blank page; migration runs cleanly.

## Milestone 2 — Authentication
- **Objective:** Staff can log in/out; sessions enforced.
- **Dependencies:** M1.
- **Tasks:** `User`/`Role` models; login page; session issuance; `requireRole` middleware; logout;
  password reset (basic).
- **DB changes:** `Restaurant`, `User` tables.
- **UI changes:** Login page, protected-route redirect.
- **API changes:** `/api/auth/*`.
- **Testing:** unit — password hashing/verification; integration — login issues valid session,
  protected route rejects unauthenticated request.
- **Definition of Done:** each of the 5 roles can log in and hit `/api/auth/me` correctly; wrong
  password rejected; unauthenticated request to any protected route returns `401`.

## Milestone 3 — Database (full schema)
- **Objective:** Entire schema from `06-database-schema.md` migrated and seedable.
- **Dependencies:** M1.
- **Tasks:** Add all remaining Prisma models; write a seed script (sample restaurant, categories,
  menu items, ingredients, a couple of staff accounts per role).
- **DB changes:** full schema live.
- **UI/API changes:** none yet.
- **Testing:** migration + seed run clean on a fresh DB.
- **Definition of Done:** `prisma db seed` populates a realistic demo restaurant end-to-end.

## Milestone 4 — Layout / Navigation
- **Objective:** Role-aware app shell.
- **Dependencies:** M2, M3.
- **Tasks:** Sidebar + header per `12-navigation-architecture` (master doc); role-based nav item
  visibility (paired with server-side route guards, not a substitute for them); dashboard
  placeholder page.
- **UI changes:** shell layout, nav components.
- **API changes:** `/api/dashboard/summary` (stubbed/minimal).
- **Testing:** each role sees only its permitted nav items; direct URL access to a
  disallowed page still `403`s server-side even if nav hides the link.
- **Definition of Done:** logging in as each role shows the correct nav and blocks
  disallowed pages.

## Milestone 5 — Tables
- **Objective:** Floor management working end to end.
- **Dependencies:** M3, M4.
- **Tasks:** TableSection/Table CRUD (Owner/Manager); Tables page with live status grid.
- **DB changes:** none new (already in M3).
- **UI changes:** Tables page, section/table setup screens.
- **API changes:** `/api/table-sections`, `/api/tables`, `/api/tables/:id/status`.
- **Testing:** status transitions respect the table state machine; unauthorized roles blocked.
- **Definition of Done:** Owner can configure sections/tables; Waiter/Cashier see live status grid.

## Milestone 6 — Menu
- **Objective:** Full menu management, ready for POS to consume.
- **Dependencies:** M3, M4.
- **Tasks:** Category/Item/Variant/Modifier CRUD UI + API; availability toggle; image upload.
- **UI changes:** Menu list, add/edit item, categories, modifiers pages.
- **API changes:** all standard-CRUD menu endpoints.
- **Testing:** validation (name required, price > 0, category required) enforced both client and
  server side.
- **Definition of Done:** Owner/Manager can build a full menu with variants and modifier groups.

## Milestone 7 — POS
- **Objective:** Waiter/Cashier can build and submit an order.
- **Dependencies:** M5, M6.
- **Tasks:** Table/order-type selection, menu browser + cart, variant/modifier selection, notes,
  discount entry, tax/service-charge calculation service (`15` calculations doc), send-to-kitchen.
- **UI changes:** POS page, cart component.
- **API changes:** `POST /api/orders`, `PATCH /api/orders/:id/items`,
  `POST /api/orders/:id/send-to-kitchen`, `POST /api/orders/:id/discount`.
- **Testing:** unit tests on the calculation service (subtotal/tax/discount/round-off) with edge
  cases (0 discount, 100% discount, mixed tax-inclusive settings); integration — full order
  creation flow.
- **Definition of Done:** a Waiter can seat a table, build a cart with modifiers, and send it to
  the kitchen; table status flips to `OCCUPIED`.

## Milestone 8 — Orders (management/detail view)
- **Objective:** Orders list/detail, editable pre-kitchen, cancel/hold flows.
- **Dependencies:** M7.
- **Tasks:** Orders list page, order detail page, cancel/hold actions with required reason +
  audit log entry.
- **API changes:** `GET /api/orders`, `GET /api/orders/:id`, status-transition endpoints for
  cancel/hold.
- **Testing:** state-machine guard rejects invalid transitions (e.g. `COMPLETED → PREPARING`).
- **Definition of Done:** any valid order state transition works; invalid ones are rejected with
  a clear error, and cancellations are audit-logged.

## Milestone 9 — Kitchen
- **Objective:** Kitchen Display fully functional.
- **Dependencies:** M7.
- **Tasks:** Kitchen queue page (polling), per-item status update, order-ready aggregation logic.
- **API changes:** `/api/kitchen/queue`, `/api/kitchen/order-items/:id/status`.
- **Testing:** integration — order sent from POS appears in queue within one poll interval; all
  items `READY` flips order to `READY`.
- **Definition of Done:** an order sent from POS is visible and actionable on Kitchen Display
  without a page refresh (within the polling interval).

## Milestone 9.5 — Aggregator Orders (Zomato / Swiggy) — Must Have, starts in parallel with M1
- **Objective:** Zomato and Swiggy orders flow into the same Orders/Kitchen pipeline as dine-in
  and takeaway, with status sync back to each platform.
- **Dependencies (engineering):** M7 (POS/order model), M9 (Kitchen).
- **Dependency (non-engineering, start immediately):** apply for POS-partner approval with
  Zomato and Swiggy — or select and onboard with a middleware/order-hub provider — starting the
  same week as Milestone 1. This is the actual critical path for this milestone, not the code.
- **Tasks:** webhook/API receiver endpoint(s) with signature validation; idempotent order
  ingestion keyed on `(source, externalOrderId)`; `ChannelMenuMapping` CRUD UI (Owner/Manager);
  channel badge on Orders/KDS/Tables surfaces; status-sync calls back to the platform on order
  state changes; out-of-stock propagation from Kitchen to `ChannelMenuMapping.isActive`.
- **DB changes:** already modeled in `06-database-schema.md` (`OrderSource`, `Order.source`,
  `Order.externalOrderId`, `Order.externalRaw`, `ChannelMenuMapping`).
- **UI changes:** channel badges wherever orders are listed; Channel Menu Mapping settings page;
  incoming-aggregator-order accept/reject affordance (may auto-accept per restaurant setting).
- **API changes:** `/api/webhooks/zomato`, `/api/webhooks/swiggy` (or a single
  `/api/webhooks/{channel}` if using a unified order-hub), plus internal status-sync calls
  triggered from the existing order-status-transition service — not a separate code path, to
  avoid duplicating business logic (see `04-system-architecture.md`'s "do not over-engineer" note).
- **Testing:** integration — webhook payload creates exactly one `Order` even if the platform
  retries delivery (idempotency test); permission test — aggregator orders never bypass the same
  state machine as POS orders; contract test against sandbox/test credentials once partner access
  is granted.
- **Definition of Done:** a test order placed through each platform's sandbox lands correctly in
  the Kitchen queue with the right items/channel badge, and a status change on our side reflects
  back on the platform within the expected latency.
- **Risk flag:** if partner approval isn't granted by the time the rest of MVP (M1–M18) is code-
  complete, this milestone blocks the M20 launch date. Track approval status explicitly in
  `14-project-decisions.md`, and consider the order-hub middleware path specifically because it
  typically has a faster onboarding path than direct dual-platform partnership.

## Milestone 10 — Billing
- **Objective:** Finalize a bill from a served order.
- **Dependencies:** M7, M9.
- **Tasks:** Bill review screen (subtotal/tax/service charge/discount/round-off), edit discount
  before payment.
- **UI changes:** Payment/bill screen.
- **API changes:** covered by order endpoints already built; add any bill-recalculation endpoint
  if needed.
- **Testing:** calculation totals match the documented formulas exactly, including rounding.
- **Definition of Done:** cashier can review a finalized, correctly-calculated bill before
  collecting payment.

## Milestone 11 — Payments
- **Objective:** Record payments, close orders.
- **Dependencies:** M10.
- **Tasks:** Payment recording UI (method, amount, split/partial), receipt view, refund flow.
- **API changes:** `POST /api/orders/:id/payments`, `POST /api/orders/:id/refund`.
- **Testing:** overpayment rejected; partial payment leaves `PARTIALLY_PAID`; full payment closes
  order and frees the table.
- **Definition of Done:** cashier can close a bill in ≤3 clicks after totals are finalized; table
  returns to `AVAILABLE`.

## Milestone 12 — Inventory
- **Objective:** Recipes + automatic stock deduction + manual adjustments.
- **Dependencies:** M6, M11.
- **Tasks:** Ingredient CRUD, recipe linking UI, stock-deduction service triggered on
  `Order → COMPLETED`, manual adjustment/wastage UI, low-stock flagging.
- **API changes:** `/api/ingredients`, `/api/inventory/*`.
- **Testing:** unit — deduction math (item qty × recipe qty) across multiple recipe ingredients;
  integration — completing an order with recipe-linked items correctly reduces stock and creates
  `InventoryTransaction` rows.
- **Definition of Done:** completing an order with a recipe-linked item deducts the right
  ingredient quantities automatically, visible in the transaction log.

## Milestone 13 — Suppliers
- **Objective:** Supplier records ready for purchases.
- **Dependencies:** M12.
- **Tasks:** Supplier CRUD.
- **Definition of Done:** Owner/Manager can maintain a supplier list.

## Milestone 14 — Purchases
- **Objective:** Restocking flow, cost tracking.
- **Dependencies:** M12, M13.
- **Tasks:** Purchase entry UI (supplier + line items), auto stock-in on save,
  `costPerUnit` update on `Ingredient`.
- **API changes:** `/api/purchases`.
- **Testing:** integration — saving a purchase creates matching `PURCHASE_IN` transactions and
  raises `currentStock` correctly.
- **Definition of Done:** a purchase entry restocks ingredients and updates cost, end to end.

## Milestone 15 — Expenses
- **Objective:** Non-inventory cost tracking.
- **Dependencies:** M4.
- **Tasks:** Expense CRUD UI + API.
- **Definition of Done:** Owner/Manager can log and list expenses by category/date.

## Milestone 16 — Customers & Reservations
- **Objective:** Customer records; table reservations (Should Have — build after MVP core is solid).
- **Dependencies:** M5, M7.
- **Tasks:** Customer CRUD; reservation creation/status; link reservation → table on arrival.
- **API changes:** `/api/customers`, `/api/reservations`.
- **Definition of Done:** a reservation can be created, and seating the customer correctly
  transitions the table and links the order to the customer.

## Milestone 17 — Reports
- **Objective:** All MVP reports live.
- **Dependencies:** M11, M12, M15.
- **Tasks:** Sales, menu-performance, inventory, and expense report pages + endpoints, with
  date-range and filter controls.
- **API changes:** `/api/reports/*`.
- **Testing:** report totals reconciled against known seeded test data.
- **Definition of Done:** Owner can pull an accurate sales report for an arbitrary date range and
  trust the numbers against manually-computed test fixtures.

## Milestone 18 — Analytics / Dashboard polish
- **Objective:** Owner/Manager landing dashboard fully live.
- **Dependencies:** M17.
- **Tasks:** Wire dashboard summary endpoint to real aggregates; low-stock alerts;
  kitchen-queue/table-status widgets.
- **Definition of Done:** Dashboard reflects live data with no stubbed values.

## Milestone 19 — Testing Hardening
- **Objective:** Close testing gaps before launch.
- **Dependencies:** all prior milestones.
- **Tasks:** Fill out unit coverage for all calculation/business-logic services; integration tests
  for every state machine (Order, Table, Payment); E2E test for the critical path
  (Login → Table → Order → Kitchen → Ready → Bill → Payment → Close Table); permission tests
  (e.g. Kitchen cannot reach financial reports).
- **Definition of Done:** critical-path E2E passes; permission boundary tests pass for all 5 roles.

## Milestone 20 — Deployment
- **Objective:** Live in production for the restaurant to actually use.
- **Dependencies:** M19.
- **Tasks:** Per `13-deployment-plan.md` — hosting setup, env vars, migrations run on deploy,
  backups configured, error monitoring wired in, domain + HTTPS.
- **Definition of Done:** production URL live, HTTPS enforced, backups running, error monitoring
  reporting, staff can log in and complete a real order end to end in production.

---

## Sequencing Notes

- M1–M4 are strictly sequential (each depends on the last).
- M5 and M6 can run in parallel once M4 is done (Tables and Menu don't depend on each other).
- M7 (POS) is the critical-path milestone — nothing past it can be tested realistically without it.
- M13–M16 (Suppliers, Purchases, Expenses, Customers/Reservations) can be reordered or run in
  parallel; none blocks the others.
- M17–M18 (Reports/Dashboard) should come after the modules they report on are stable, not before.
