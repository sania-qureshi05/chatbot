# 09 — User Flows

Every major workflow, mapped step by step. These are the flows the E2E tests in
`12-testing-strategy.md` are built against.

## Waiter Flow — Dine-in Service

```
Login
  ↓
Dashboard (or straight to Tables, depending on staff preference)
  ↓
Tables → tap an Available table
  ↓
POS opens with that table pre-selected
  ↓
Select items → choose variant/modifiers → add notes → repeat for full order
  ↓
Send to Kitchen  →  Order status: NEW → CONFIRMED, Table status: AVAILABLE → OCCUPIED
  ↓
(Waiter is free to serve other tables while kitchen works)
  ↓
Kitchen prepares → marks items Ready → Order status: READY
  ↓
Waiter sees Ready flag (Tables page or a lightweight notification) → serves food
  ↓
Order status: SERVED
  ↓
Table requests the bill → Waiter/Cashier opens Payment
  ↓
Payment recorded → Order: COMPLETED, Table: OCCUPIED → AVAILABLE
```

**Edge paths:** guest wants to add more items after sending to kitchen → `PATCH
/api/orders/:id/items` is only valid pre-`CONFIRMED`; once kitchen has the order, additional items
are a *new* line added to the same order via the standard add-item flow (kitchen sees it as a new
KOT on the same table, not a blocked edit) — guest cancels before food is made → Cancel with
required reason, audit-logged, table freed.

## Cashier Flow — POS / Billing

```
Login
  ↓
POS (order type: Dine In with a table selected by a waiter, or Takeaway)
  ↓
Build/verify order
  ↓
Review cart → apply discount if applicable (capped %, or escalate to Manager for more)
  ↓
Tax + service charge auto-calculated
  ↓
Payment → select method(s) → record
  ↓
Receipt generated → print/share
  ↓
Order: COMPLETED, table (if dine-in) freed
```

## Kitchen Flow

```
Login
  ↓
Kitchen Display (queue view, dark theme)
  ↓
New order card appears (highlighted briefly) — from POS or from a Zomato/Swiggy webhook, no
  difference in how it's handled here beyond the channel badge
  ↓
Accept → status: PREPARING
  ↓
Cook items → mark Ready (per item or per order, depending on kitchen preference/config)
  ↓
All items Ready → Order: READY → Waiter/delivery-pickup notified
```

## Owner Flow — Oversight

```
Login
  ↓
Dashboard (sales, table/kitchen summary, alerts at a glance)
  ↓
Sales → drill into a report for a specific date range
  ↓
Orders → spot-check individual orders, including aggregator orders (channel filter)
  ↓
Inventory → check low-stock alerts, review recent stock transactions
  ↓
Expenses → log or review non-inventory costs
  ↓
Reports → run sales/menu/inventory/expense reports for the period needed
  ↓
Settings → adjust tax rate, service charge, or table layout as needed (Owner-only)
```

## Manager Flow — Day-to-Day Operations

```
Login
  ↓
Dashboard
  ↓
Tables / Kitchen — spot-check floor and kitchen status during service
  ↓
Staff — handle a shift change, deactivate a departing employee
  ↓
Reports — pull a shift-end sales summary
  ↓
(No Settings access — anything requiring a tax-rate or system-config change escalates to Owner)
```

## Aggregator Order Flow — Zomato/Swiggy (Cashier + Kitchen perspective)

```
Customer orders on Zomato or Swiggy app
  ↓
Platform sends order via webhook/partner API → /api/webhooks/{channel}
  ↓
Order created: source = ZOMATO|SWIGGY, items resolved via ChannelMenuMapping, status: CONFIRMED
  ↓
Order appears on Kitchen Display with a channel badge, same as a dine-in KOT
  ↓
(Optional, per restaurant setting) Cashier/Manager reviews and accepts, or it auto-accepts
  ↓
Kitchen prepares → marks Ready  →  status-sync call notifies the platform (e.g. "ready for pickup")
  ↓
Delivery rider collects → Order: COMPLETED (payment already settled by the platform in the
  standard case; cash-on-delivery is the documented exception, using a Payment record like any
  other order)
  ↓
Order appears in Reports/Dashboard alongside dine-in/takeaway, filterable by channel
```

**Edge paths:** kitchen 86's an ingredient mid-shift → `MenuItem.isAvailable = false` propagates
to every linked `ChannelMenuMapping`, marking it out-of-stock on Zomato/Swiggy immediately, so the
platform stops accepting orders for something the kitchen can't make — a webhook retry (network
blip on the platform's side) must not create a duplicate order, enforced by the
`(source, externalOrderId)` uniqueness constraint on `Order`.

## Reservation Flow

```
Customer calls/requests a table ahead of time
  ↓
Manager/Cashier: Reservations → Create → customer, party size, date/time, table (optional at
  creation, can be assigned closer to the time)
  ↓
Reservation: CONFIRMED, table (if assigned) shows Reserved on the Tables page
  ↓
Customer arrives → Reservation → Seat → Table status: Reserved → Occupied, links to a new Order
  with that Customer attached
  ↓
No-show past a grace window → Manager marks NO_SHOW, table released back to Available
```

## Permission-Boundary Flows (tested explicitly, not just assumed)

- Kitchen attempts to open `/reports` or `/settings` directly by URL → server returns `403`,
  page renders the permission-denied state, not a broken/blank screen.
- Cashier attempts a discount above their configured cap → API rejects with a clear message
  directing to Manager/Owner approval, not a silent clamp to the max allowed value.
- Waiter attempts to record a payment (e.g. by guessing the URL) → `403`, since Waiter has no
  Payments access per the RBAC matrix in `03-user-roles.md`.
