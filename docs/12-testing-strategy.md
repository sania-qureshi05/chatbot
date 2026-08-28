# 12 — Testing Strategy

## Unit Tests

Target: anything that computes a number or enforces a rule, in isolation from the DB/HTTP layer.

| Area | What's tested |
|---|---|
| Order calculation service | Subtotal, tax (inclusive/exclusive), discount (percentage/fixed), service charge, round-off — including edge cases: 0 discount, 100% discount, discount exceeding subtotal (must clamp, never go negative), tax-inclusive pricing math |
| Inventory deduction service | `item qty × recipe qty` across multiple `RecipeIngredient` rows per order item; multiple order items sharing an ingredient sum correctly |
| Order state machine | Every valid transition succeeds; every invalid transition (e.g. `COMPLETED → PREPARING`) is rejected |
| Table state machine | `AVAILABLE → OCCUPIED → BILLING → AVAILABLE`; rejects e.g. `AVAILABLE → BILLING` with no active order |
| Payment aggregation | Cumulative payments vs. total → correct `paymentStatus` (`PARTIALLY_PAID` vs `PAID`); overpayment rejected |
| RBAC guard | `requireRole([...])` allows/denies correctly for every role × every guarded action combination |
| Aggregator webhook idempotency | Same `(source, externalOrderId)` submitted twice → second call is a no-op, not a duplicate `Order` |
| Validation schemas | Every form schema (menu item, order, payment, inventory adjustment) rejects invalid input with the right field-level error |

## Integration Tests

Target: real DB, real Prisma queries, real service-layer calls — no mocked persistence layer.

- **Orders:** create → add items → send to kitchen → status transitions → payment → completion,
  verifying DB state at each step (Order, OrderItem, Payment rows, Table status).
- **Payments:** split payment across two methods sums correctly; refund reduces effective paid
  amount and is audit-logged.
- **Inventory:** completing an order with recipe-linked items produces the correct
  `InventoryTransaction` rows and updates `Ingredient.currentStock` correctly; a purchase does the
  reverse (`PURCHASE_IN`).
- **Aggregator ingestion:** a simulated Zomato/Swiggy webhook payload creates a correctly-mapped
  `Order` (via `ChannelMenuMapping`); a retried webhook does not create a duplicate; a status
  change on our side triggers the correct outbound status-sync call (mocked at the network
  boundary, but the internal call must fire).
- **Database operations generally:** soft-deleted entities (`MenuItem`, `Ingredient`, etc.) are
  excluded from normal list queries but still resolve correctly on historical `Order`/
  `OrderItem` records that reference them.

## End-to-End Tests

**Critical path** (the one that must never break):
```
Login → Table → Order → Kitchen → Ready → Bill → Payment → Close Table
```
Run this as Waiter (create/send) + Kitchen (accept/ready) + Cashier (bill/payment) in sequence,
verifying the table returns to `AVAILABLE` at the end.

**Additional E2E flows:**
- Takeaway order (no table) start-to-finish.
- Aggregator order (simulated webhook) start-to-finish, including the Kitchen Display showing the
  correct channel badge and the out-of-stock propagation when an item is marked unavailable
  mid-flow.
- Reservation → seat → order → payment → table freed.

**Permission tests** (run as every role against every guarded route):
- Kitchen staff cannot reach `/reports`, `/settings`, `/staff`, `/expenses`, `/purchases`, or the
  Payments endpoints — direct URL access returns the permission-denied state, and the underlying
  API returns `403` regardless of what the UI shows.
- Cashier cannot access Settings or Staff management.
- Waiter cannot record payments or apply the Manager-tier discount cap.
- Manager cannot access Settings or create another Manager/Owner account.

## Test Data / Fixtures

- Seed script (from Milestone 3) doubles as the fixture base for integration/E2E tests — one
  seeded restaurant, a full menu with variants/modifiers/recipes, ingredients with known stock
  levels, and one account per role, so tests don't each hand-build their own fixtures from scratch.
- Aggregator tests use recorded sample payloads (sanitized, no real customer data) for each
  platform rather than hitting live sandbox environments in CI — live sandbox contract tests run
  separately (see below), not on every commit.

## Contract Tests (Zomato/Swiggy specifically)

Because this is now Must Have with an external dependency, add a dedicated contract-test suite
that runs against each platform's sandbox/test credentials once partner access is granted —
separate from the regular CI suite, since it depends on external service availability and
shouldn't block unrelated commits. Run on a schedule (e.g. nightly) plus manually before any
release that touches the aggregator integration code path.

## What "Definition of Done" Means for Testing (applies per milestone in `11`)

A milestone isn't done when the happy path works in manual click-through — it's done when:
1. Unit tests cover its calculation/business-logic pieces.
2. An integration test exercises its main flow against a real (test) database.
3. Manual verification confirms the UI states (loading/empty/error/permission) actually render,
   not just the success case.
4. Any new permission boundary introduced has an explicit denial test, not just an allow test.
