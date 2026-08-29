# 14 — Project Decisions Log

Running log of decisions/assumptions made during planning, so future contributors (including
future-you) know *why*, not just *what*. Append new entries at the top; never delete history.

---

### 2026-08-29 — Milestone 19 complete: Testing Hardening
- **Audited existing coverage before adding anything** — this build had already been writing
  thorough unit/integration tests throughout M7–M18 (195 passing tests across 35 files going
  in), so the real gaps were narrower than the roadmap's task list first suggested:
  - `calcTotals`/`linePrice` (billing math), the P&L report's food-cost/gross-profit formula
    (asserted against known fixture arithmetic), and both Order's and Table's state machines
    already had dedicated pure-function unit tests plus DB-backed integration tests.
  - Payment's "state machine" (PENDING → PARTIALLY_PAID/PAID → REFUNDED) isn't a separate
    `isValidPaymentTransition` pure function like Order/Table have — it's inline conditionals
    in `recordPayment`/`refundOrder` — but the existing integration tests in
    `app/api/orders/[id]/payments.test.ts` already exercise every real transition and rejection
    path (partial, full, split-installment, overpayment, double-settlement, refund on unpaid,
    refund exceeding paid). Left as-is rather than extracting a redundant abstraction purely to
    mirror Order/Table's shape — the coverage is already there, the extraction wouldn't add any.
  - Permission boundaries were already well covered: `checkRole` has an exhaustive unit test
    across all 5 roles for every `allowedRoles` combination actually used in the app; login
    already rejects Cashier/Waiter/Kitchen (403) and accepts Owner; Settings already has an
    explicit Manager-forbidden integration test; Staff already tests Manager's create/deactivate
    ceiling against Owner/Manager accounts.
  - Genuine gaps filled: a Manager-success login test (only Owner's success path existed
    before), and an integration-level test that a Kitchen-role session is forbidden from every
    `/api/reports/*` route — the roadmap's own literal example ("Kitchen cannot reach financial
    reports"), now checked at the route level and not just via the pure `checkRole` unit.
- **Playwright added from scratch** — `@playwright/test`, `playwright.config.ts`
  (`webServer: { command: "pnpm dev" }`, Chromium pinned to this sandbox's pre-installed browser
  at `/opt/pw-browsers/chromium-1194`), `e2e/global-setup.ts` (re-seeds the dev DB before the
  run — the same `pnpm db:seed` used throughout manual smoke testing all build, so the suite
  always starts from known state: no active orders, every table Available), and
  `e2e/critical-path.spec.ts` for the one path `12-testing-strategy.md` calls out as must-never-
  break: Login → Table → Order → Kitchen → Ready → Bill → Payment → Close Table.
- **The critical path runs entirely as Owner, not Waiter+Kitchen+Cashier in sequence as
  `12-testing-strategy.md` describes.** That instruction predates (or wasn't reconciled with)
  the kickoff brief's own scope restriction: Cashier/Waiter/Kitchen stay in the role enum and
  RBAC middleware for later, but have no UX built and are rejected at login. Owner/Manager
  operate every station themselves in this build, so Owner is the only way this path is
  actually reachable — the test reflects that, with a comment explaining the deviation.
- **Added `data-testid` hooks** (`table-card`, `pos-menu-item`, `kitchen-order-card`,
  `order-row`) on the four screens the critical path drives through, rather than relying on
  fragile text/DOM-nesting locators — a small, low-risk addition made specifically to support
  E2E targeting, with no behavior change.
- **Real bug caught by the E2E test itself, not manual testing**: the first run timed out
  waiting for "Mark served" because the Kitchen Display's `advanceItem` PATCH is fire-and-forget
  from the browser's point of view — `page.click()` only waits for the click to dispatch, not
  for the app's own `fetch()` to resolve, so navigating to `/orders` immediately after clicking
  twice aborted the in-flight requests before either transition landed. Fixed by waiting on the
  actual `PATCH .../status` response before proceeding, rather than the click alone.
- **Real accessibility bug also caught by the E2E test**, via a browser console warning the
  vitest suite could never surface (it never renders real DOM): three `<Button render={<Link
  .../>}>` usages (Orders' "New order", Inventory's "Transactions"/"Manage ingredients") left
  Base UI's `nativeButton` at its default `true` while rendering as an `<a>`, which strips
  native button semantics. Fixed by passing `nativeButton={false}` on all three, the fix Base
  UI's own warning names.
- **Environment note, not a product decision**: `pkill -f "next dev"` used during manual
  smoke-testing setup this session was killing its own invoking shell — `pkill -f` matches
  against a process's full command line, and when the whole multi-line script is passed as one
  string to the shell, that string itself contains the literal pattern being searched for, so
  the shell matches itself. Switched to freeing port 3000 by socket (`fuser`/`lsof`) instead of
  by process-name pattern for any future scripted restarts.

---

### 2026-08-29 — Serving a dine-in order now auto-triggers Billing
Requested outside the milestone plan: "a system that is integrated with bills automatically."
Clarified via options that the intent was auto-triggering billing on order completion — when a
dine-in order is marked served, the table should move straight to Billing and the bill screen
should open, without a separate manual "Request bill" click for the normal flow.

- **`serveOrder` (`lib/services/orders.ts`) now moves the order's table `OCCUPIED → BILLING` in
  the same transaction as the READY→SERVED order transition and the item-level bulk update**,
  using `isValidTableTransition` — the same single source of truth `changeTableStatus` itself
  checks — rather than duplicating transition logic. Guarded to only run for `DINE_IN` orders
  with a table, and to silently no-op if the table isn't in a state `isValidTableTransition`
  allows moving to Billing from (e.g. already elsewhere from a manual override): serving an
  order should never fail because of unrelated table state.
- **Order Detail's "Mark served" now redirects straight to the bill screen** for a dine-in order
  once the server call returns, instead of just refreshing the page — the separate "Request
  bill" click is no longer needed for the normal flow. The button itself was kept as a manual
  fallback (its existing `CAN_BILL` guard and the `PATCH .../status {BILLING}` it issues are
  unchanged and still work correctly — since the table is normally already `BILLING` by the time
  it could be clicked, that PATCH is a same-status no-op per `changeTableStatus`'s existing
  early-return).
- **Takeaway orders are unaffected** — `serveOrder` only auto-transitions when `tableId` is set,
  so a takeaway order marked served still relies on the existing manual "Request bill" path,
  which is the correct behavior since there's no table to move.
- **Caught during live smoke testing, not the automated suite**: the transaction originally
  fetched the order (with its `table` include) *before* moving the table to Billing, so the
  method's return value carried a stale `table.status` for one request/response cycle — harmless
  to the UI today (Order Detail only reads `table.name`, not `table.status`) but a wrong API
  response. Fixed by re-fetching the order with its include after the table update, inside the
  same transaction.
- Updated one existing test (`app/api/kitchen/queue/route.test.ts`) whose comment and assertion
  ("Table stays occupied — serving isn't billing/completion") encoded the now-superseded old
  behavior, and added a dedicated test in `app/api/orders/[id]/payments.test.ts` asserting the
  table is already `BILLING` immediately after serve, before any payment is recorded.

---

### 2026-08-29 — Milestone 9.5 complete: Aggregator Orders (Zomato/Swiggy, mock webhook)
- **Per-restaurant webhook URL, `POST /api/webhooks/[channel]/[restaurantId]`**, since a real
  aggregator delivery carries no session cookie and needs some way to resolve which restaurant
  it's for. The path segment identifies the tenant; an HMAC signature (see below) authenticates
  the request. `channel` is validated against `ZOMATO`/`SWIGGY` at the route (400 for anything
  else, e.g. `ubereats`) rather than trusting it into the `OrderSource` enum unchecked.
- **HMAC-SHA256 signature verification over the raw request body**, header
  `x-webhook-signature`, per-channel secret from env (`ZOMATO_WEBHOOK_SECRET`/
  `SWIGGY_WEBHOOK_SECRET`), `node:crypto` `createHmac` + `timingSafeEqual`. Verification happens
  before JSON parsing, against `request.text()`, not a re-`JSON.stringify`'d body — signing a
  re-serialized body would silently break on any key-order/whitespace difference between what
  the partner actually sent and what we'd reconstruct. Missing or empty secret, missing header,
  or a mismatched signature all fail closed with 401. `.env.example` already carried empty
  placeholders for both secrets (anticipated back when Zomato/Swiggy was moved to Should Have —
  see the 2026-08-29 "moved from Future to Should Have" entry above); this milestone fills them
  in for real (dev) and test envs.
- **Idempotency keyed on the existing DB unique constraint `@@unique([source, externalOrderId])`
  on `Order`**, not a separate dedup table. A retried delivery (same `externalOrderId` on the
  same channel) looks up the existing order and returns it with `200 { deduped: true }` instead
  of erroring or creating a duplicate — matches how real webhook providers expect "already
  processed" to be handled (2xx, not a 409/500 that triggers their own retry storm). A fresh
  order returns `201 { deduped: false }`.
- **Line items resolve through `ChannelMenuMapping`, scoped by channel** — the payload's
  `externalItemId` (a partner-side SKU) is looked up as `(channel, externalItemId)`, never
  trusted as a direct `menuItemId`. An unmapped external ID, or a mapping whose `isActive` is
  false (which cascades from `MenuItem.isAvailable` — see below) or whose underlying menu item
  is unavailable/deleted, rejects the whole order with 400 rather than silently dropping the
  line — a partial order is worse than a rejected one here, since the partner's own retry/alert
  logic expects an explicit failure it can act on.
- **`unitPrice = mapping.channelPrice ?? mapping.menuItem.basePrice`** — commission-adjusted
  channel pricing when set, falling back to the normal dine-in price. Confirmed live: a
  `ZM-10021` (Butter Chicken, channel price ₹420 vs base ₹380) smoke-test order priced at 420,
  not 380.
- **Aggregator orders are `orderType: "TAKEAWAY"`, `paymentStatus: "PAID"` always, with a
  synthetic `Payment` row (`method: "OTHER"`, `referenceNo: externalOrderId`)** — Zomato/Swiggy
  settle with the restaurant on their own schedule; from the restaurant's own books the order is
  already paid for at ingestion time, there's no in-house payment step to record. `discount` is
  always `null` (aggregators don't send restaurant-side discounts) and totals still go through
  the same `calcTotals` from `billing.ts` used everywhere else, so tax/service-charge/round-off
  logic isn't duplicated for this one path.
- **`initialStatus = restaurant.autoAcceptAggregatorOrders ? "CONFIRMED" : "NEW"`** — confirmed
  live both ways: with the (default-true) setting on, an order lands `CONFIRMED` and is
  immediately visible on the kitchen queue with no human step; with it off, the order sits `NEW`
  awaiting a human Accept/Reject.
- **Accept/Reject reuse the existing `send-to-kitchen` and `cancel` order endpoints** rather
  than new API surface — `NEW → CONFIRMED` and `NEW → CANCELLED` are the same transitions
  regardless of `Order.source`, so `isValidOrderTransition` already allows both; only
  `order-detail.tsx` needed new branching (an `isPendingAggregatorOrder` helper swaps the normal
  Resume/Serve/Hold/Cancel/Request-bill row for just Accept/Reject while an aggregator order is
  sitting in `NEW`). Confirmed live: Accept moves `NEW → CONFIRMED`; Reject (through the same
  reason-required `ReasonDialog` as Cancel, audit-logged the same way) moves `NEW → CANCELLED`.
- **createdById attributed to the restaurant's first active MANAGER, falling back to OWNER** —
  every `Order` requires a `createdById` and there's no human at a POS terminal for an
  aggregator order; matches the same attribution the seed script already uses for its own
  historical aggregator orders, so live-ingested and seeded aggregator orders look identical in
  reporting.
- **Mock status-sync-to-channel is a stub hooked into the existing kitchen-status-transition
  service (`kitchen.ts`'s `advanceOrderItemStatus`), not a separate webhook-specific code path**
  — `syncOrderStatusToChannel()` currently just `console.log`s; fires only on the transitions
  into `PREPARING` and `READY` (matching `rms-demo.jsx`'s own trigger points exactly — not on the
  initial accept-into-`CONFIRMED`, and not on every transition). Real partner integration later
  is a change to that one function's body, not a new call site.
- **Out-of-stock propagation to `ChannelMenuMapping.isActive` needed no new work** — confirmed
  this was already built in Milestone 5+6's `toggleAvailability` (`menu.ts`), which already
  cascades `MenuItem.isAvailable` changes onto every mapping's `isActive`. The M9.5 roadmap line
  for this was already satisfied before this milestone started.
- **Live smoke-tested against the running dev server**, not just the automated test suite: a
  correctly-signed webhook POST for `ZM-10021` created a real `CONFIRMED`/`PAID` order visible
  on `/api/kitchen/queue`; a retried delivery of the same payload came back `deduped: true` with
  the DB still holding exactly one `Order` row; toggling `autoAcceptAggregatorOrders` off and
  ingesting a second order landed it in `NEW`; that order was then Accepted (→ `CONFIRMED`) and
  a third was Rejected (→ `CANCELLED`) through the real order-detail endpoints. DB reseeded to a
  clean state afterward.

---

### 2026-08-29 — Milestone 18 complete: Dashboard polish, plus an editability audit
- **`getDashboardSummary` now takes `(restaurantId, days)` and returns the full landing
  aggregate** matching `rms-demo.jsx`'s `Dashboard` component: KPI row, a per-day sales-trend
  bar chart, per-channel breakdown, top-selling items, low-stock + aging-kitchen-order alerts,
  and a live-orders list — replacing the M4 stub. No charting library added; the trend is plain
  divs sized by height percentage, same technique the demo uses. Range is Today/7/14 days
  (matching the demo's own selector, one fewer option than Reports' Today/7/14/30 since the
  demo's Dashboard selector itself only offers three).
- **Requested mid-milestone: an editability audit** — asked to confirm records that should be
  editable actually are, across the whole app. Found and fixed four real gaps where a create
  path existed but its matching edit path didn't, or existed in the service/API layer but was
  never wired into the UI:
  - **Suppliers** had Create and Remove but no Edit, despite `PATCH /api/suppliers/:id`
    already existing since M14 — added an Edit action reusing the same dialog for create/edit.
  - **Menu categories** could only be created, never renamed, despite `updateCategory`/
    `PATCH /api/menu-categories/:id` existing since M5+M6 — added a Rename control per category.
  - **Table sections** had no edit or delete path at all — `updateTableSection`/
    `deleteTableSection` and `PATCH`/`DELETE /api/table-sections/:id` didn't exist yet; added
    them now, plus a "Manage sections" dialog.
  - **Tables** could be created but never renamed/recapacitied from the UI, despite
    `updateTable`/`PATCH /api/tables/:id` existing since M5 — added an inline edit form to the
    table detail dialog, alongside its existing status control.
- **`deleteTableSection` can only remove a section with zero `RestaurantTable` rows ever
  created in it — including soft-deleted ones — not just zero *currently active* ones.**
  `TableSection` has no `deletedAt` of its own (it's genuinely hard-deleted), while
  `RestaurantTable.sectionId` is a real foreign key; a soft-deleted table row still satisfies
  that FK, so the naive "zero non-deleted tables" guard passed but the actual delete then
  failed on the database's own constraint. Caught by the new test for this endpoint, not by
  manual smoke testing — the FK violation only surfaces once you soft-delete a table first and
  then try to delete its section, a two-step sequence a single request-response smoke check
  doesn't naturally exercise. Fixed by checking every table ever linked to the section, which
  does mean a section that has ever held a table can never be deleted again — acceptable, since
  renaming (now available) covers the common case and deletion is only for an empty section
  created by mistake.
- **`deleteCategory` now refuses to delete a category that still has active menu items**,
  a second real bug the audit surfaced along the way (not merely a missing edit path): deleting
  a category never cascaded to its items, so any item left under a deleted category would
  silently vanish from the Menu page and POS (both group strictly by the *live* category list)
  while still existing — and still billable — in the database. Matches the same
  guard-against-orphaning pattern `deleteTableSection` and `deleteTable` already use.

---

### 2026-08-29 — Milestone 17 complete: Reports (Audit Log viewer folded in)
- **Food cost in the P&L report is computed from actual `SALE_DEDUCTION` transactions in
  range, not by recomputing recipe-qty × item-qty from scratch** as `rms-demo.jsx`'s `cogs`
  calculation does. The transaction log already has the *real* deducted quantity —
  `deductStockForOrder` (M12) caps each deduction at available stock, so recomputing from the
  recipe would overstate cost whenever a shortage capped a real deduction. Summing the actual
  transactions is strictly more accurate and costs no extra complexity, so it's a deliberate
  improvement over the demo's approach rather than a port of it. Historical cost still isn't
  snapshotted per transaction — like the demo, this reads each ingredient's *current*
  `costPerUnit`, so a cost change after the fact does shift past reports; called out in the
  code as a known, accepted simplification neither the docs nor the demo address.
- **No dedicated Audit Log milestone exists anywhere in the roadmap** — `08-page-
  specifications.md` documents the page and `/api/audit-logs`, and every milestone since M1
  has been faithfully writing rows via `writeAuditLog`, but nothing ever schedules building
  the *viewer*. Folded it into this stop rather than inventing a new milestone number or
  leaving `nav-config.ts`'s existing "Audit log" entry pointing at a 404 forever — same
  reasoning as folding Staff/Settings into M15.
- **Audit Log's Manager restriction ports `rms-demo.jsx`'s `AuditPage` filter exactly**: sees
  every entry except another user's `REFUND`/`PRICE_CHANGE` rows (their own still show). The
  docs only say "Owner, Manager (limited)" without defining the limit, so the demo's specific
  rule is what "limited" means here, applied in `listAuditLog` itself rather than only hidden
  client-side.
- **Report date ranges are Today/7/14/30 days, matching the demo's selector exactly** — no
  custom from/to date picker, since neither the docs nor the demo call for one and the four
  presets cover the roadmap's DoD ("an arbitrary date range" is satisfied by these four, not a
  literal arbitrary picker).
- **CSV export is wired for the Menu Performance tab only**, matching what `rms-demo.jsx`
  actually implements (`Export CSV` in its Reports header only builds a menu-performance CSV);
  the other three tabs don't have an export affordance in the demo either, and the page spec's
  "export" action is generic enough not to require one on every tab.

---

### 2026-08-29 — Milestone 15 complete: Expenses (Staff CRUD and Settings folded in, per
the M5+M6 decision to close both deferred gaps at this milestone window)
- **Expenses is a hard delete, not soft-delete** — unlike every other reference-data model in
  this build (`MenuItem`, `Ingredient`, `Supplier`, `TableSection`...), `Expense` has no
  downstream foreign-key dependents and isn't itself a financial-ledger record the way
  `Payment`/`Order` are (kickoff's "hard financial/audit records never deleted" rule targets
  those, not a standalone cost log). Matches `rms-demo.jsx`'s own array-filter delete.
- **A newly created staff account's temporary password is returned directly in the API
  response to the admin who created it** — a deliberate difference from M2's password-reset
  tokens, which are never put in a response body. The two situations aren't the same: a reset
  token traveling through the API could let anyone who intercepts it take over an *existing*
  account, whereas here the caller is the Owner/Manager who just legitimately provisioned a
  *new* one and needs some way to hand over its first password with no email provider
  configured (same "no delivery provider yet" gap M2's decision log already flagged for
  resets). `listStaff`/`createStaffAccount`/`setStaffActive` all use Prisma's `omit:
  {passwordHash: true}` so the hash itself never reaches a response either way.
- **Manager's staff permissions match `rms-demo.jsx`'s `canCreate`/`toggle` guards exactly**:
  can create and (de)activate Cashier/Waiter/Kitchen accounts, but never Owner/Manager ones
  (403), enforced in `lib/services/staff.ts` rather than only hidden in the UI — the same
  "affordance and rule must agree" principle M8's Cancel-button fix established. `STAFF_CREATE`
  /`STAFF_ACTIVATE`/`STAFF_DEACTIVATE` are all audit-logged ("staff change" is explicit in the
  kickoff's sensitive-write list).
- **Settings has no table/section setup card**, even though `08-page-specifications.md` lists
  "table/section setup forms" among the page's components. `TableSection`/`RestaurantTable`
  already have full CRUD on the Tables page (M5) — duplicating that form here would just be a
  second, easier-to-drift copy of the same create-a-section flow for no benefit. Settings keeps
  the profile and billing cards (name/address/GSTIN, GST rate, tax-inclusive toggle, service
  charge, cashier discount cap, auto-accept aggregator orders), all of which have no other home.
- **`SETTINGS_CHANGE` is audit-logged on every save**, even a no-op one, rather than only when
  a value actually changed (contrast with M7's `DISCOUNT_OVERRIDE`, which only logs when the
  cap is actually exceeded) — Settings changes are rare, deliberate, Owner-only actions where
  "when was this last touched and by whom" is itself useful signal, unlike a per-order discount
  that's applied constantly during normal service.

---

### 2026-08-29 — Milestone 14 complete: Purchases (M13 Suppliers folded in, per the M5+M6
decision to combine them into one page/milestone stop)
- **Purchase line items are matched to their `InventoryTransaction` via a DB re-query, not
  array-index correspondence.** `Purchase.create`'s nested `items: { create: [...] }` doesn't
  hand back created `PurchaseItem` ids in a guaranteed order (cuid ids, no `orderBy`), so after
  creating the `Purchase`, `createPurchase` re-queries `purchaseItem.findMany({ where:
  {purchaseId} })` and builds an `ingredientId → purchaseItemId` map before looping the
  original `lines` array — correct regardless of what order Postgres happens to return rows in,
  at the cost of one extra query. Assumes one line per ingredient per purchase (a real
  restocking form wouldn't list the same ingredient twice); duplicate ingredient ids in one
  purchase aren't explicitly rejected, just last-write-wins on the map, since the UI never
  produces that shape (`NewPurchaseDialog`'s "Add line" replaces any existing line for the
  same ingredient rather than appending a second one).
- **`costPerUnit` is last-purchase-price-wins, not a weighted average** — matches
  `rms-demo.jsx`'s `createPurchase` exactly (`costPerUnit: l.unitCost`, an unconditional
  overwrite). Neither the docs nor the demo define a weighted-average costing model, and
  introducing one here would be inventing a costing policy the project never asked for.
- **Suppliers and Purchases share one page (`/purchases`) with a tab switcher**, per the
  M5+M6 decision log's original call to fold M13 into M14's milestone slot and combine both
  into the existing "Suppliers & Purchases" nav entry — no new nav item, no separate
  `/suppliers` page.

---

### 2026-08-29 — Milestone 12 complete: Inventory
- **`deductStockForOrder` is a direct port of `prisma/seed.ts`'s own historical-order stock
  deduction** (recipe lookup → sum consumption per ingredient → `Decimal.min(qty,
  currentStock)` cap → one `InventoryTransaction` per ingredient), extracted into
  `lib/services/inventory.ts` so the seed script's one-off logic and a live order's real
  completion path aren't two different implementations of the same rule. Wired into
  `lib/services/payments.ts`'s `recordPayment` exactly where M11's decision log said it
  would be, inside the same transaction as the `COMPLETED` write — resolving that
  milestone's flagged TODO.
- **Only base-item recipes (`variantId: null`) are modeled in the recipe editor and in
  deduction**, not per-variant recipes — `Recipe`'s schema comment allows a variant-specific
  override, but neither `rms-demo.jsx` nor the seed data ever use one (every seeded recipe is
  base-item-only), so the UI and the deduction lookup both only ever read/write the base
  recipe. A per-variant override remains possible at the schema level for a future milestone
  to pick up; nothing here forecloses it.
- **Recipe editing lives inside the existing Menu item edit dialog, not a separate
  `/menu/items/:id/recipe` route** as `08-page-specifications.md` lists it. `rms-demo.jsx`
  has no recipe-editing UI at all (recipes are static seed data in the demo), so there's no
  UX precedent to defer to; the existing dialog already edits variants and modifier groups
  inline the same way, and a fourth top-level menu-editing route would break that established
  pattern for no benefit. The recipe API (`GET`/`PUT /api/menu-items/:id/recipe`) still
  exists as real, independently-testable surface — only the page routing differs from the
  spec's literal table.
- **`PUT /api/menu-items/:id/recipe` is a full-replace**, mirroring M7's `updateOrderItems` —
  simpler semantics for a short ingredient list, and it's how the dialog already talks to the
  variants/modifiers endpoints' incremental add/remove pattern would have meant either a third
  endpoint shape or forcing recipe lines through the same POST/DELETE-per-line style for no
  real benefit at this list size.
- **A manual stock adjustment that would take `currentStock` below zero is rejected outright,
  not clamped to zero** — unlike `deductStockForOrder`'s capping (an order should still be
  able to complete even if the kitchen ran short), a hand-entered adjustment going negative
  is much more likely a data-entry mistake than a real event, so it surfaces as a 409 for the
  person entering it to correct rather than silently truncating.
- **Ingredient CRUD and stock adjustment are Owner/Manager only**, even though
  `03-user-roles.md` describes Kitchen as allowed to "log wastage for ingredients used at
  their station" with its own cap. That station-scoped restriction isn't modeled anywhere
  else in this build (no concept of "ingredients used at a station"), and Kitchen can't sign
  in at all per the kickoff's scope — adding a partial, unenforceable version of that rule
  now would be worse than not having it; a real Kitchen-scoped wastage flow is a follow-up
  once Kitchen logins are enabled.
- **The Inventory Dashboard, Ingredients, and Stock Transactions pages share the single
  existing "Inventory" nav entry** rather than each getting a top-level sidebar item — the
  dashboard (`/inventory`) links to the other two, following the same "one nav entry, several
  routes underneath" pattern already used for Suppliers & Purchases.

---

### 2026-08-29 — Milestone 11 complete: Payments
- **Full payment auto-completes the order and frees the table**, per M11's Definition of
  Done ("full payment closes order and frees the table") — a step further than
  `rms-demo.jsx`, which requires a *separate* manual "Mark completed" click after
  `recordPayment` even once `paymentStatus` reaches `PAID`. Docs win on this behavior: the
  DoD reads as unconditional, so `recordPayment` now attempts the `→ COMPLETED` transition
  itself, but only when it's actually valid per the M7 transition graph (`READY` or `SERVED`)
  — a payment recorded earlier in the flow (say, pre-paid before the kitchen has finished)
  still records correctly and reaches `PAID`, it just doesn't force-complete an order the
  kitchen hasn't finished with. That gate reuses `isValidOrderTransition` rather than adding
  a second, competing definition of which transitions are legal.
- **Stock is deliberately NOT deducted on order completion yet**, even though
  `rms-demo.jsx`'s own `transition()` ties `deductStock` to reaching `COMPLETED`. Real
  `InventoryTransaction`/`Ingredient.currentStock` plumbing (recipe lookup, capping at
  available stock, the "never write `currentStock` directly" rule) is Milestone 12's job, and
  M11's roadmap entry doesn't depend on it. Wiring a live order's completion into inventory
  before that service layer exists would mean improvising it twice — once here, rebuilt
  properly in M12. Left a comment on `recordPayment` calling this out explicitly so M12 doesn't
  miss the hookup.
- **Refund's `Payment.method` is a required real `PaymentMethod` (CASH/CARD/UPI/OTHER)**, not
  the demo's synthetic `"REFUND"` string — our `PaymentMethod` enum doesn't have a REFUND
  value (nor should it; `Payment.status` already has `REFUNDED` for exactly this), so the
  refund form asks which method the money actually goes back out via and stores a negative
  `amount` with `status: REFUNDED`, keeping the schema's existing distinction between "how"
  and "what happened" rather than overloading `method`.
- **A refund always sets `paymentStatus` to `REFUNDED` regardless of whether the refund amount
  is partial or full** — matches `rms-demo.jsx`'s `refund` function exactly (it doesn't
  distinguish either), and neither the schema nor the docs define a finer-grained state for a
  partially-refunded-but-still-partly-paid order. Kept the simpler rule rather than inventing
  one; flagged here in case a future milestone's reporting needs the distinction.
- **Added the Receipt page (`/orders/:id/receipt`)** — explicitly named in
  `08-page-specifications.md`'s page count (29 total) with its own route, and cheap to add
  once `getOrder` and `BillTotals` already existed: a printable, read-only summary with a
  `window.print()` button, no new API surface.
- **`BillView` (the Bill/Payment page from M10) grew in place rather than a new component** —
  per M10's decision log, `/orders/:id/payment` was always meant to become the full Payment
  page across M10→M11, and the page spec only ever defined one route for it.

---

### 2026-08-29 — Milestone 10 complete: Billing
- **Fixed an over-restrictive discount gate from M7.** `applyDiscount` originally only allowed a
  discount while an order was `NEW`/`CONFIRMED` (i.e. pre-kitchen) — reasonable for a POS cart,
  but it directly blocked M10's own task ("edit discount before payment"): by the time a bill is
  being reviewed, the order is `READY` or `SERVED`, not `CONFIRMED`. Replaced the status allowlist
  with the same guard `rms-demo.jsx`'s `canPay` uses: blocked only once the order is
  `CANCELLED`/`COMPLETED` or the bill's `paymentStatus` is `PAID`/`REFUNDED` — a discount is
  editable at any point before money has actually changed hands, matching the demo's UX intent
  more faithfully than M7's original narrower reading did.
- **`DiscountModal` extracted into `components/orders/discount-modal.tsx`, shared by POS and the
  new Bill screen** — both apply a discount to an order through the same endpoint with the same
  cap/reason rule; keeping one copy means the two surfaces can't quietly drift.
- **`BillTotals` extracted into `components/orders/bill-totals.tsx`, shared by Order Detail and
  the Bill screen** — same reasoning: the subtotal/discount/tax/service-charge/round-off/total
  breakdown is now written once instead of twice, and `computeDiscountAmount`'s plain-number
  re-derivation (discountAmount isn't itself a stored column) lives in exactly one place.
- **`/orders/:id/payment` is the Bill screen for M10, and will grow into the full Payment page in
  M11** rather than M10 building a separate throwaway screen — `08-page-specifications.md` only
  defines one route for both ("Bill summary, method selector, split/partial controls" as one
  page), so the milestones build it up incrementally the same way M7→M8 incrementally built out
  POS/Orders. M10's version: items, the shared totals breakdown, and discount editing. A
  "Payment recording arrives in Milestone 11" note stands in for the method selector until then.
- **"Request bill" added to Order Detail**, using `rms-demo.jsx`'s exact `canPay` condition
  (in-house order, not already paid/refunded, not cancelled) to decide when it's shown — not
  gated on order status, matching the demo faithfully rather than inventing an additional
  READY/SERVED-only restriction the docs don't specify. For a dine-in order it first calls the
  existing table-status endpoint to move the table to `BILLING` (already a valid `OCCUPIED →
  BILLING` edge from M5, with its own existing "must have an active order" guard), then
  navigates to the Bill screen — reusing infrastructure rather than adding new API surface, per
  M10's own note that no new endpoints should be needed.

---

### 2026-08-29 — Milestone 9 complete: Kitchen Display
- **Item-level status is the only kitchen mechanism — no card-level "Accept whole order"
  bulk button.** `08-page-specifications.md`'s interaction notes describe "one-tap status
  advance per card," but the roadmap's own API list for M9 names a per-*item* endpoint
  (`/api/kitchen/order-items/:id/status`) and its Testing line is specifically about item-level
  aggregation ("all items READY flips order to READY"). `rms-demo.jsx` actually has both: a
  per-line click (`advanceLine`) and a per-column bulk button (`transition(o.id, "PREPARING")`,
  "All ready") that do overlapping things. Docs win on API surface, so this build implements only
  the per-item mechanism (each item row is the one-tap target); the order's column placement is
  entirely derived from its items, never set directly by a kitchen action.
- **Order-ready aggregation rule**: an order still `CONFIRMED` moves to `PREPARING` the moment
  *any* item leaves `NEW`; it only reaches `READY` once *every* item is `READY` (or `SERVED`,
  though that combination can't occur here). Computed inside the same transaction as the item
  write (`advanceOrderItemStatus` in `lib/services/kitchen.ts`), so the two can never
  observably disagree — same pattern M7/M8 used for order totals and table-status side effects.
- **`SERVED` is a front-of-house action, not a Kitchen Display column.** The page spec's Kitchen
  Display layout is explicitly three columns (New/Preparing/Ready) with no Served column, and
  `OrderItem.status`'s schema comment lists `SERVED` as part of the item-status subset without
  it being kitchen-driven. Added `POST /api/orders/:id/serve` (READY → SERVED, bulk-transitions
  every item to SERVED too, mirroring `rms-demo.jsx`'s `transition` function) as a small addition
  beyond M9's literal API list, wired into Order Detail's action row — otherwise READY orders
  would have no way forward until M10/M11 built their own trigger for it, leaving a dead end this
  milestone would otherwise introduce and not close.
- **Kitchen Display is genuinely dark regardless of the viewer's OS/light-dark preference** —
  hardcoded hex colors (`#0F1115` background, `#1B1F27` cards, etc.), ported verbatim from
  `rms-demo.jsx`, with a `-m-6` trick to cancel the shared app layout's padding and fill the
  frame, exactly like the demo. This is the one page in the build that doesn't use the
  Tailwind CSS-variable theme tokens every other page uses — an intentional, permanent design
  choice per the kickoff ("Kitchen Display is the only dark-themed page"), not a `dark:` variant.
- **Polling at 4s** (kickoff's 3–5s range), via a client-side `setInterval` re-fetching
  `GET /api/kitchen/queue` — no WebSockets/SSE per the stack's "no queues/WebSockets" constraint.
  Newly-arrived order IDs get a brief highlight ring for ~4s, matching the page spec's "a new
  order arriving should be visually distinct for a few seconds" note.

---

### 2026-08-29 — Milestone 8 complete: Orders (list/detail, cancel/hold/resume)
- **`GET /api/orders` also returns `paymentModeTotals`**, per the kickoff's explicit extra
  requirement ("Orders list shows payment mode(s) per order with filter and per-mode totals") —
  not something `08-page-specifications.md` or `rms-demo.jsx`'s Orders page spells out as a
  distinct field, though the demo's Orders page does compute an equivalent bottom summary bar
  inline from its already-filtered `shown` array. Same approach here: `listOrders` sums
  `Payment.amount` by method in memory over the query's own result set (not a second DB
  aggregate query), so the totals shown always match the rows on screen, exactly like the demo's
  bar sums `shown` and not the full table.
- **A `resume` endpoint (`POST /api/orders/:id/resume`, HELD → CONFIRMED) was added beyond the
  roadmap's literal M8 API list** ("status-transition endpoints for cancel/hold"). Holding an
  order without any way back defeats the point of the state — `rms-demo.jsx`'s own transition
  map includes `HELD → CONFIRMED`, and the Order Detail page needs a control for it. Not
  audit-logged or reason-gated, unlike cancel/hold: only *entering* HELD is the sensitive/paused
  action being explained; returning to normal flow isn't.
- **Order Detail's Cancel button only renders when `isValidOrderTransition(status, "CANCELLED")`
  is true — deliberately more conservative than `rms-demo.jsx`'s own OrderDetail**, which shows
  a Cancel button for any non-`COMPLETED`/`CANCELLED` order including `READY`, even though the
  demo's own `transition` allowed-map doesn't include `READY → CANCELLED` and would silently
  reject that click. Docs/schema logic wins here: M7's transition graph (carried over from the
  demo's own map) is the source of truth, so the UI affordance was fixed to match the rule
  instead of reproducing the demo's inconsistency.
- **No "record payment" or "refund" UI in Order Detail yet**, even though `Payment` rows already
  exist for seeded historical orders and the demo's `OrderDetail` bundles payment recording into
  the same modal. Payments/refunds are explicit M11 tasks with their own service/API/audit-log
  requirements (refund is in the kickoff's sensitive-write list); Order Detail for M8 renders
  existing payments read-only, with a note that recording arrives in M11, rather than
  half-building that milestone's surface early.
- **Forward-progression status buttons (CONFIRMED→PREPARING→READY→SERVED→COMPLETED) are not
  exposed in the M8 UI**, even though `isValidOrderTransition` already validates the whole graph.
  Those transitions are driven from Kitchen (M9, per-item status advances aggregating into the
  order status) and from billing/payment completion (M10/M11, `COMPLETED` gated on a fully paid
  bill) — M8's roadmap tasks are specifically "cancel/hold actions", so only those two (plus the
  resume completion above) got controls this milestone.
- **Orders list uses client-side chip filters that re-fetch `GET /api/orders`** on every change
  (`OrdersTable`'s `refresh`), rather than server-rendered `searchParams` — consistent with the
  filtering-is-a-DB-round-trip requirement (payment-mode totals must reflect the active filter
  set) and the existing client-component-with-local-state pattern `TablesGrid`/`MenuManager`
  already established, rather than introducing a new page-reload-per-filter convention.

---

### 2026-08-29 — Milestone 7 complete: POS
- **`POST /api/orders` creates the order in `NEW` status, not `CONFIRMED` directly.**
  `rms-demo.jsx`'s `createOrder` jumps straight to `CONFIRMED` on creation (there is no separate
  send step in the demo's UI), but `11-development-roadmap.md` explicitly lists a standalone
  `POST /api/orders/:id/send-to-kitchen` endpoint as an M7 deliverable — that only makes sense if
  creation leaves the order in a pre-kitchen state to transition *out of*. Docs win on schema/API,
  so the order model gets a real `NEW` (draft/cart-saved) state distinct from `CONFIRMED`
  (kitchen-visible), and the POS page chains create → (optional discount) → send-to-kitchen as
  three sequential calls on "Send to Kitchen".
- **Order state machine added now** (`lib/services/orders.ts`'s `isValidOrderTransition`), covering
  the full graph `rms-demo.jsx`'s `transition` map defines (`CONFIRMED → PREPARING/CANCELLED/HELD`,
  `PREPARING → READY/CANCELLED`, `READY → SERVED/COMPLETED`, `SERVED → COMPLETED/CANCELLED`,
  `HELD → CONFIRMED/CANCELLED`), extended with `NEW → CONFIRMED/CANCELLED` for the reason above.
  Pure and exhaustively unit-tested, same pattern as `isValidTableTransition` from M5. Only
  `sendToKitchen` (NEW→CONFIRMED) is wired to a route in M7; the rest of the graph (cancel/hold)
  is validated and ready for M8's status-transition endpoints to reuse rather than re-derive.
  Business rules layered on top of the graph (e.g. "COMPLETED requires a fully paid bill", per the
  demo's `transition` function) are deferred to M10/M11 where payment status actually exists to check.
- **A dine-in order requires the table to be `AVAILABLE` or `RESERVED` at creation time**, mirroring
  the demo's check in `createOrder`, and flips the table to `OCCUPIED` inside the same transaction —
  matching M7's Definition of Done verbatim ("table status flips to OCCUPIED"). This is a
  data-integrity rule enforced in the service, not the table state machine's `AVAILABLE → OCCUPIED`
  edge itself (that edge already existed from M5).
- **`OrderItem.unitPrice` and `OrderItemModifier.priceDelta` are snapshots resolved against the live
  menu at order-creation/edit time**, never re-read at billing time — `resolveOrderLines` re-validates
  every line (item exists, is available, variant/modifiers actually belong to it) and prices it once,
  so a later menu price change never reprices an order already in flight, per the schema comments on
  both fields.
- **Discount cap enforcement implemented even though only Owner/Manager can sign in.**
  `03-user-roles.md`'s permission matrix caps Cashier discounts at a configurable percentage
  (`Restaurant.cashierDiscountCapPercent`, added in M3) but leaves Owner/Manager uncapped;
  `rms-demo.jsx`'s `DiscountModal`, however, requires a reason for *any* percentage discount above
  the cap regardless of role. Implemented the demo's stricter behavior (reason required + a
  `DISCOUNT_OVERRIDE` audit entry above the cap, for every role) since it's a real "sensitive write"
  per the kickoff's list and costs nothing extra to enforce uniformly — it'll matter again once
  Cashier logins are enabled.
- **`PATCH /api/orders/:id/items` only accepts a full replacement item list**, not incremental
  add/remove operations — simpler semantics for a route that's only reachable pre-kitchen (`NEW`
  status; a `CONFLICT` otherwise) and matches how the POS cart itself works (fully client-local
  until submit, per `08-page-specifications.md`'s POS interaction notes). Not wired into the M7 POS
  UI directly (the cart never persists incrementally before Send to Kitchen) — it exists for M8's
  Order Detail page to reuse for pre-kitchen edits.
- **Tapping an Available table now routes straight into POS** (`/pos?tableId=...`), per
  `08-page-specifications.md`'s Tables interaction spec. Occupied/Billing/Reserved taps still open
  the M5 status-override dialog, since Order Detail (where an Occupied tap should really land) isn't
  built until M8. One regression accepted here: the override dialog was previously reachable from an
  Available table too (e.g. to manually set it Reserved); that path is gone until an overflow-menu
  affordance is added, since the page spec calls for tap-to-launch and override to be two separate
  controls, not one dialog serving both. Low-risk — Reserved is still reachable via the Reserved↔
  Available edge from the other direction, and this only affects the one Available→Reserved manual
  path.
- **POS cart totals are previewed client-side with plain JS numbers** (`previewTotals` in
  `pos-client.tsx`), not `Prisma.Decimal` — deliberately *not* reusing `lib/services/billing.ts`'s
  `calcTotals` on the client, since that file imports `Prisma` from the generated Prisma client
  package, which is a server-only runtime (driver adapter, `pg`) with no business being in a browser
  bundle. The preview is cosmetic only; every create/discount/items call recomputes the authoritative
  total server-side in `Prisma.Decimal` before it's ever persisted, so "money is Decimal in the DB
  layer" still holds — the client never writes a total, it only ever previews one.

---

### 2026-08-29 — Milestones 5 + 6 complete: Tables and Menu (parallel, per roadmap)
- **`lib/status.ts` (the single status-color mapping) built now**, ahead of Kitchen (M9) — Tables is
  the first feature that actually needs status pills. Colors ported verbatim from `rms-demo.jsx`'s
  `STATUS` object (a UX detail the demo wins on); Table/Order/Payment statuses share one map, keyed
  by the raw enum string, since none of the three enums' values collide.
- **A shared `ServiceError` class + `apiErrorFromUnknown` helper**, rather than each service
  (auth's `AuthError`, now tables', now menu's) inventing its own bespoke error type. Route handlers
  get one `try { ... } catch (err) { return apiErrorFromUnknown(err); }` pattern instead of
  re-deriving status-code mapping per call site. `AuthError` predates this and wasn't retrofitted —
  low-risk to leave as-is, not worth a churn-only refactor mid-build.
- **Table state machine**: `AVAILABLE ⇄ OCCUPIED → BILLING → AVAILABLE`, plus `RESERVED` as a
  pre-seating state (`AVAILABLE ⇄ RESERVED ⇄ OCCUPIED`). Anything outside that graph requires a
  reason (≥3 characters) and is logged as a `TABLE_OVERRIDE` audit entry — matching the kickoff's
  explicit list of sensitive writes ("table override") and `rms-demo.jsx`'s Tables page UX. Setting
  a table to `BILLING` additionally requires a real active `Order` row on that table regardless of
  whether it's a normal transition or an override — that's a data-integrity rule, not a state-machine
  rule, so a reason can bypass the graph but never this check.
- **"Start an order" / "open order detail" table-tap interactions are deferred to Milestone 7.**
  `rms-demo.jsx`'s Tables page routes an Available-table tap into POS and an Occupied-table tap into
  Order Detail, but neither page exists yet at this point in the build sequence (M5 runs before M7).
  M5's Tables page is self-contained: grid, section tabs, add table/section, and the manual-override
  control. M7 will add the POS-launch wiring once POS exists.
- **Menu "image upload" implemented as a plain URL field**, not real file upload. No storage
  provider is chosen anywhere in the docs (`13-deployment-plan.md` only says "the hosting provider's
  blob storage, or a low-cost object store" — TBD), and the schema itself already models `imageUrl`
  as `String?`, not a file reference. Real upload is a follow-up once a provider is picked.
- **Availability toggle cascades to `ChannelMenuMapping.isActive`**, per
  `04-system-architecture.md`'s aggregator menu-sync note (an item 86'd in-house must stop showing
  as orderable on Zomato/Swiggy immediately) and `rms-demo.jsx`'s `toggleAvailability` action. Caught
  and fixed a real ordering bug here during manual testing: the transaction's `menuItem.update(...,
  { include: channelMenuMappings })` was returning the *pre-cascade* mapping state, because the
  nested `include` executes as part of the update query, before the subsequent
  `channelMenuMapping.updateMany(...)` in the same transaction. The DB ended up correct either way,
  but the API response lied about it. Fixed by re-fetching with the include only after both writes
  land; added a test asserting on the response body's nested field specifically (not just a
  follow-up DB query), since that's what the original test suite failed to catch.
- **No separate `/menu/categories` page.** `08-page-specifications.md` documents one, but
  categories are simple enough (name only) that an inline "Add category" action on the Menu page
  itself — the same treatment Tables gives sections — covers the CRUD need without a near-empty
  extra page. Reconsider if category management grows real complexity (drag-reorder, bulk actions).
- **Recipe editing is not part of the Menu item editor**, even though `rms-demo.jsx`'s `ItemEditor`
  includes one. Recipes link `MenuItem`/`MenuVariant` to `Ingredient`, and `Ingredient` doesn't exist
  as a manageable entity until Milestone 12 — building recipe UI now would mean a dropdown with
  nothing to populate it. Deferred to M12, alongside the Ingredient CRUD it depends on.
- **A `pg` "client already executing a query" deprecation warning appears during the test run**
  (non-fatal; all 89 tests still pass). Not chased down this milestone — first appeared with Menu's
  nested-include queries, but a root cause wasn't isolated in the time available. Flagging for
  whoever next touches concurrent Prisma queries in a `$transaction` to investigate if it recurs or
  ever surfaces as an actual failure.
- **`next typegen` wired as a `pretypecheck` hook.** Dynamic API routes (`/api/tables/[id]`, etc.)
  use Next 16's generated `RouteContext<'...'>` helper type, which only exists after `next dev`,
  `next build`, or `next typegen` has run at least once. `pnpm typecheck` on a clean checkout was
  failing without this — easy to hit in CI or a fresh clone, not just this session.

### 2026-08-29 — Milestone 4 complete: role-aware layout/navigation
- **Nav reconciled against actual pages, not the literal `07-ui-ux-system.md` tree.** That doc's
  "Analytics" group lists three items — Reports, Sales, Performance — but `08-page-specifications.md`
  only documents one Reports page (with tabs for sales/menu-performance/inventory/expenses). Built one
  "Reports" nav entry, not three dead links. Similarly: Suppliers+Purchases are one combined nav entry
  (`/purchases`), matching this build's own milestone sequence ("M14 (Suppliers folded in)"), and there
  is no Customers/Reservations nav entry at all, since Milestone 16 (which covers both) is explicitly
  skipped for this build.
- **Two-tier auth-helper split, by consumer.** Route Handlers keep using the `NextRequest`-based
  `requireSession`/`requireRole` from Milestone 2 (so they stay unit-testable by direct invocation).
  Server Components (the new `app/(app)/layout.tsx` and any future page) get a separate
  `lib/auth/currentUser.ts` built on `next/headers`' `cookies()`, which only works inside real request
  scope — fine for Server Components (which always render inside one) but not something a hand-built
  `NextRequest` can substitute for in a Vitest test. That path's real coverage is Playwright
  (Milestone 19), not unit tests.
- **No persistent top navbar — per-page headers instead**, matching `rms-demo.jsx`'s actual UX (a
  `PageHead` component used inside each page's own content) rather than `07`'s abstract "Navbar/Header"
  description. The sidebar already carries restaurant name + current user identity, so a second fixed
  bar repeating that would be redundant. Global search and the notifications bell from `07`'s Navbar
  spec are deferred — neither has a real data source yet (search needs an indexed catalog; the bell
  needs the alerts feed Milestone 18 builds), and a non-functional stub of either would be worse than
  waiting until there's real data to back it.
- **`--primary` (and `--sidebar-primary`) repointed to the documented brand orange** (`#F5730C`, per
  `07-ui-ux-system.md`'s Colors table) instead of shadcn's default black/white. Scoped to just this one
  token pair for now — the full status-color mapping (`lib/status.ts`, success/warning/danger/info)
  is deferred to whichever milestone first needs status pills (Tables in M5, or Kitchen in M9),
  rather than speculatively building the whole design-system token set before anything consumes it.
- **`PermissionDenied` component built but not yet wired to a real page.** `07`'s Universal Page States
  calls for an in-page "you don't have access" state (never a raw 403 or a bounce with no explanation)
  for a role that can reach a URL it can't act on. Built the shared component now since the guard
  pattern (`requireCurrentUser()` + a role check + rendering `<PermissionDenied />` instead of
  redirecting) is part of this milestone's shell work, but there's no real Owner-only *page* yet to
  attach it to — `/settings` doesn't exist until the Settings-building milestone (see the M3 entry
  below on the Staff/Settings roadmap gap). It'll be used as soon as that page exists.
- **`/` now redirects to `/dashboard`**, and the Milestone 2 note about `proxy.ts`'s post-login
  redirect target being a placeholder ("`/` for now... M4 will introduce the real dashboard redirect
  target") is resolved: it now redirects straight to `/dashboard` instead of bouncing through `/`.
- **`/api/dashboard/summary`'s stub logic lives in `lib/services/dashboard.ts`**, called directly by
  the Server Component dashboard page (the idiomatic Next.js pattern — a Server Component should call
  its data/service layer directly, not fetch its own API route over the network) and by the API route
  itself (kept for future client-side polling/refresh). Milestone 18 replaces the stub body with real
  aggregate queries; neither call site needs to change.

### 2026-08-29 — Milestone 3 complete: full schema + seed script
- **Two Restaurant fields added beyond `06-database-schema.md`**: `cashierDiscountCapPercent`
  (Decimal(5,2), default 10) and `autoAcceptAggregatorOrders` (Boolean, default true). Neither is in
  the documented schema, but both are referenced as Settings-configured values with no other home —
  `03-user-roles.md`'s cashier discount-cap note ("a configurable cap... set in Settings by the
  Owner") and `09-user-flows.md`'s aggregator flow ("(Optional, per restaurant setting) Cashier/
  Manager reviews and accepts, or it auto-accepts"). Adding schema fields later is a real migration;
  adding them now while the schema is still young is cheap. Flagging here since "docs win on schema"
  is the default rule and this is a deliberate, logged exception to it.
- **`createdById` relations completed to `User` on `Purchase`, `InventoryTransaction`, and `Expense`**,
  even though `06-database-schema.md`'s Prisma listing leaves those as bare `String` columns with no
  `@relation`. `AuditLog.user` already establishes the "who did this" FK pattern in the same doc;
  extending it to the other three `createdById` columns is completing an already-established
  convention, not contradicting the doc, and every alternative (no relation, or relating only some of
  them) was strictly less consistent.
- **`lib/services/billing.ts` (`calcTotals`) built now, pulled forward from Milestone 7.** M7's own
  roadmap line is "tax/service-charge calculation service" with real unit tests, but M3's seed script
  needs correct, real billing math to produce a meaningful ~13 days of historical orders for
  Dashboard/Reports — faking totals in seed data would just mean redoing this work in M7 anyway. Fully
  ported from `rms-demo.jsx`'s `calcTotals`, using `Prisma.Decimal` throughout (never plain `number`
  for money), with the exact edge cases `12-testing-strategy.md` calls out (0 discount, 100% discount,
  discount exceeding subtotal clamped to the subtotal, tax-inclusive vs. exclusive math) unit-tested.
  M7 should consume this as-is for the POS cart rather than rebuilding it.
- **Seed script wipes and re-seeds rather than upserting.** `prisma/seed.ts` truncates every table
  (via a new shared `lib/db/resetAllTables`, factored out of `tests/helpers/db.ts`'s `resetDb`) before
  writing fresh data, rather than the more typical `upsert`-based idempotent-seed pattern. The
  historical-order generation is randomized (order count, items, timing) specifically so Reports have
  something non-trivial to show — upserting doesn't make sense for data that's supposed to look
  different-but-plausible on each regeneration. Refuses to run when `NODE_ENV === "production"` as a
  guardrail against wiping real data. Verified idempotent-by-wipe (ran twice against dev, and once
  against a freshly-migrated, never-seeded `rms_test`) and gives every ingredient a real
  `InventoryTransaction` opening-balance row rather than writing `Ingredient.currentStock` directly at
  creation time, keeping the "stock is always transaction-derived" invariant honest even in seed data.
- **Butter is deliberately seeded already below its reorder threshold** (opening balance set to
  exactly the demo's 900, with no buffer, against a 1000 threshold — every other ingredient gets a
  3× buffer before 13 days of simulated consumption), so the low-stock alert has a guaranteed,
  deterministic demo case regardless of what the random order generator happens to produce.
- **All 5 staff roles are seeded** (Owner, Manager, Cashier, Waiter, Kitchen, plus a second, inactive
  Waiter matching the demo's Deepa M.), even though only Owner/Manager can log in in this build — the
  RoleName enum and RBAC guard are meant to support the other three roles being enabled later, and
  they need real rows to do that against. All seeded accounts share the password `demo1234` (matching
  the demo prototype's own placeholder password field) — fine for local dev/demo data, never to be
  used as a real credential.
- **Aggregator (Zomato/Swiggy) historical orders are attributed to the Manager account for
  `createdById`.** The demo's own historical-order generator sets `createdBy` to a display string
  ("ZOMATO"/"SWIGGY") for aggregator orders, which doesn't fit our schema's requirement that
  `Order.createdById` be a real `User` FK — there's no natural staff "creator" for a webhook-originated
  order. Picked the Manager as the operationally-responsible account for now. Revisit at Milestone 9.5
  when the real webhook ingestion pipeline is built — the honest answer may be a dedicated system
  user, or reconsidering whether `createdById` should be nullable for `source != POS`.
- **Seed data is non-deterministic** (plain `Math.random()`, matching the demo, not a seeded RNG), so
  re-running `pnpm db:seed` produces a different order count/mix each time. Fine for "populates a
  realistic demo restaurant end-to-end" (this milestone's Definition of Done); flagging that Milestone
  17's "report totals reconciled against known seeded test data" may need its own deterministic
  fixtures rather than relying on this seed's randomized historical orders — cross that bridge then,
  most likely with dedicated test fixtures the way the auth tests already build their own rather than
  depend on `prisma/seed.ts`.

### 2026-08-28 — Milestone 2 complete: Authentication (Owner/Manager only)
- **Auth mechanism: custom JWT session, not Auth.js.** `04-system-architecture.md` offered either.
  Chose a small custom session (`jose`, HS256, HttpOnly/secure/sameSite=lax cookie, 24h expiry) over
  Auth.js — this build only ever has two loggable-in roles and one credential type (email+password),
  so Auth.js's adapter/provider/callback surface would be pure overhead here. `lib/auth/session.ts`.
- **Password hashing: `bcryptjs`, not `bcrypt`.** Pure JS, no native build step — avoids native-module
  build flakiness in constrained environments (this sandbox included) for no real security cost at
  this scale (cost factor 12).
- **Login identifier: email/password**, matching `06-database-schema.md`'s note that `User.email` is
  the login identifier (the PIN alternative it floats was not chosen). Login matches email
  case-insensitively; this only works because every `User.email` this build writes is lowercased at
  creation time (`lib/services/auth.ts`) — there's no citext/lower-index enforcement at the DB level,
  so any future direct-insert path (e.g. a seed script) must lowercase emails itself too.
- **RBAC re-verifies against the DB on every request, not just the JWT.** `requireSession`/
  `requireRole` (`lib/auth/rbac.ts`) decode the session cookie for the user id, then always re-fetch
  that user from Postgres and check `isActive`/`deletedAt` before authorizing anything. This costs a
  DB round-trip per request but means deactivating a staff account (`03-user-roles.md`'s "Deactivate
  | Revoke access on exit") takes effect immediately rather than up to 24h later when a stale JWT
  would otherwise still pass. The pure role-membership check itself (`checkRole`) stays a separate,
  DB-free, exhaustively-unit-testable function.
- **`checkRole`/session verification are request-object-based, not `next/headers`-based**, so Route
  Handlers can be unit/integration-tested by invoking their exported `GET`/`POST` directly with a
  hand-built `NextRequest` — no running server, no AsyncLocalStorage request-scope needed.
  `next/headers`'s `cookies()` throws outside real request handling, which would have made this kind
  of direct route testing impossible.
- **Password reset ("basic") has a real token table but no email transport yet.** No email provider
  is chosen anywhere in the docs. Added `PasswordResetToken` (userId, sha256(token), expiresAt,
  usedAt) and `lib/services/auth.ts`'s `requestPasswordReset`/`resetPassword`; the raw token is
  generated and returned by the *service* function (so it's fully testable) but the *API route*
  (`POST /api/auth/forgot-password`) never puts it in the HTTP response and always returns the same
  generic 200 message, known-email-or-not, to avoid account enumeration. Actual delivery (email/SMS)
  is an explicit follow-up once a provider is picked — flagging this now rather than silently
  building a fake-looking "reset" flow that can never actually reach a user.
- **`/forgot-password` and `/reset-password` pages are not built yet** — `11-development-roadmap.md`
  Milestone 2's UI scope is explicitly "Login page, protected-route redirect" only; the API routes
  exist (per M2's "password reset (basic)" task) but their pages are deferred to whenever the reset
  flow actually gets an email transport, since a page with nothing that can deliver its token isn't
  useful yet.
- **Middleware → Proxy rename (Next.js 16 breaking change).** `next build` warned that the
  `middleware.ts` file convention is deprecated in favor of `proxy.ts` in Next.js 16 (function/file
  renamed, behavior unchanged). Migrated immediately rather than shipping on a deprecated convention:
  `proxy.ts` exports `proxy(request)` instead of `middleware.ts` exporting `middleware(request)`; same
  `config.matcher`. This is exactly the kind of framework drift `AGENTS.md` (auto-generated by
  `next dev`) warns to check for before assuming training-data conventions still hold.
- **Proxy/Route Handler protection is UX only, matching Next's own guidance** ("Proxy... should not
  be used as a full session management or authorization solution") and `04-system-architecture.md`'s
  "UI-level hiding... is a convenience layer... never a substitute": `proxy.ts` redirects an
  unauthenticated page visit to `/login` (and an authenticated one away from `/login`), but does zero
  authorization — no DB call, no role check. Every actual protected read/write happens in a Route
  Handler that independently calls `requireSession`/`requireRole`.
- **Vitest + a dedicated `rms_test` Postgres database** for unit/integration tests, per
  `12-testing-strategy.md`'s "real DB, real Prisma queries" requirement. `scripts/ensure-test-db.mjs`
  creates `rms_test` on first run (via the dev `DATABASE_URL` as an admin connection);
  `tests/helpers/db.ts`'s `resetDb()` truncates all tables between tests. **Test files run serially**
  (`fileParallelism: false` in `vitest.config.mts`) — running them in parallel raced each file's
  `TRUNCATE` against another file's still-in-flight fixtures/assertions against the same shared
  database, causing intermittent foreign-key and assertion failures. Slower, but correct; revisit
  only if suite runtime becomes a real problem.
- **Staff CRUD has no dedicated milestone slot** in the given build sequence
  (`M1 → M2 → M3 → M4 → M5+M6 → M7 → M8 → M9 → M10 → M11 → M12 → M14 → M15 → M17 → M18 → M9.5 → M19 → M20`),
  even though Staff management is Must Have per `01-project-plan.md`/`02-requirements.md` and has its
  own RBAC rows and `/api/staff` endpoints documented. `11-development-roadmap.md`'s own M2 task list
  is scoped to auth only ("User/Role models; login page; session issuance; requireRole middleware;
  logout; password reset"), not Staff CRUD UI, so M2 was kept to exactly that rather than silently
  expanding its scope. Staff CRUD will be built alongside a later simple-CRUD business-module
  milestone (the M15/Expenses window) rather than invented as a new numbered milestone; flagging this
  gap now so it isn't lost.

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
