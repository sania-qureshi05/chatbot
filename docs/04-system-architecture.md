# 04 — System Architecture

## Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js (App Router) + React + TypeScript | Single codebase for UI + API, strong DX, SSR where useful (reports, dashboard) |
| UI | Tailwind CSS + shadcn/ui | Fast, consistent, accessible components without a heavy design-system build |
| Backend | Next.js Route Handlers (API routes) | No separate backend service needed for a single-restaurant system — avoids over-engineering |
| ORM | Prisma | Type-safe DB access, migrations, matches PostgreSQL well |
| Database | PostgreSQL | Relational integrity (orders/payments/inventory need real transactions), mature, cheap to host |
| Auth | Session-based auth (e.g. NextAuth/Auth.js credentials provider, or a lightweight custom JWT session) with server-side role checks | Restaurant staff logins, not third-party OAuth-first |
| Real-time (Kitchen Display, Table status) | Polling initially (short interval, e.g. 3–5s) with a documented path to WebSockets/SSE if latency becomes a real problem | Avoids introducing a separate real-time service before it's proven necessary |

This is intentionally a **monolith**: one Next.js app, one Postgres database. A single restaurant
does not need microservices, a message queue, or a separate API gateway. Introducing those would
violate the "do not over-engineer" principle in the brief.

## High-Level Layering

```
Frontend (React components, pages)
        ↓
Application / API Layer (Next.js route handlers — validates input, checks auth+role)
        ↓
Business Logic (service functions — order totals, stock deduction, state transitions)
        ↓
Prisma (typed queries, transactions)
        ↓
PostgreSQL
```

Business logic lives in dedicated service modules (e.g. `services/orders.ts`,
`services/inventory.ts`), never inline in a React component and never duplicated across two API
routes. Route handlers are thin: parse/validate request → call service → return response.

## Authentication Flow

1. Staff member submits username/PIN or email/password at `/login`.
2. Server verifies credentials against `User` (hashed password/PIN).
3. On success, server issues a session (HTTP-only, secure cookie) containing user ID + role.
4. Every subsequent request resolves the session server-side; no role/user data is trusted from
   the client.

## Authorization Flow

1. Route handler resolves the session.
2. A shared `requireRole([...])` (or permission-based equivalent) guard runs before any business
   logic executes.
3. If the role isn't permitted, return `403` — do not silently filter data, fail loudly and log
   the attempt.
4. UI-level hiding of buttons/pages is a convenience layer on top of this, never a substitute.

## Order Flow

```
Waiter/Cashier selects table (or takeaway) → builds cart (items, variants, modifiers, notes)
  → confirms → Order + OrderItems created (status: CONFIRMED) → Table status → OCCUPIED
  → Kitchen Display receives new order (poll/subscribe) → Kitchen updates item status
  → all items READY → Order status → READY → Waiter marks SERVED
  → Cashier/Waiter requests bill → Order status → BILLING equivalent (see 06 business logic doc)
  → Payment recorded → Order → COMPLETED → Table → AVAILABLE
```

## Payment Flow

```
Bill finalized (subtotal, tax, service charge, discount applied)
  → Cashier selects payment method(s) → Payment record(s) created
  → If amount paid == total → Order.paymentStatus = PAID
  → If amount paid < total → PARTIALLY_PAID (balance tracked)
  → Receipt generated
```

## Kitchen Flow

```
New Order arrives at Kitchen Display → Kitchen accepts (implicit or explicit) → PREPARING
  → per-item or per-order mark READY → Waiter notified order is ready to serve
```

## Inventory Flow

```
Order marked COMPLETED (or per-item, depending on config)
  → for each OrderItem with a linked Recipe:
      for each RecipeIngredient: deduct (item qty × recipe qty) from Ingredient.currentStock
  → InventoryTransaction (type: SALE_DEDUCTION) recorded for traceability
  → if resulting stock < reorderThreshold → low-stock flag surfaces on Dashboard
```

Purchases add stock the same way in reverse (`InventoryTransaction`, type `PURCHASE_IN`), and
manual adjustments/wastage use type `MANUAL_ADJUSTMENT` / `WASTAGE`. All stock changes go through
`InventoryTransaction` — `Ingredient.currentStock` is a derived/cached value, never edited directly,
so there is always an auditable history of why stock is what it is.

## Aggregator Order Flow (Zomato / Swiggy)

Two viable integration paths exist; both land in the same internal shape, so the choice is a
business decision (partner approval timeline, per-order commission) more than an engineering one:

- **Path A — direct partner API per platform.** Requires becoming an approved POS partner with
  Zomato and separately with Swiggy before any traffic flows; each has its own webhook/API shape
  to build and maintain going forward.
- **Path B — order-hub middleware** (e.g. an UrbanPiper/Petpooja-style aggregator hub). One
  integration on our side normalizes Zomato + Swiggy (+ others) into a single webhook contract —
  more practical for a single restaurant, since we're not maintaining two independently-evolving
  proprietary integrations ourselves.

Either way, the internal flow is:

```
Platform order placed → webhook hits our /api/webhooks/{channel} endpoint
  → payload validated (signature/secret check) → externalOrderId checked against Order
    (idempotency — a retried webhook must not create a duplicate order)
  → ChannelMenuMapping resolves platform item IDs → our MenuItem/MenuVariant IDs
  → Order created: source = ZOMATO|SWIGGY, externalOrderId set, externalRaw stored as-is
  → Order enters the SAME state machine as a POS order (CONFIRMED → kitchen queue → ...),
    tagged with a channel badge so staff always know where it came from
  → as our Order.status changes, a status-sync call pushes the update back to the platform
    (e.g. PREPARING → "being prepared", READY → "ready for rider pickup")
  → payment is typically already settled by the platform (cash-on-delivery is the exception),
    so Payment.method reflects that rather than going through the in-house Payment UI
```

Menu availability sync runs the other direction: when Kitchen marks a `MenuItem` unavailable (out
of an ingredient), that should propagate to every active `ChannelMenuMapping` so the item shows
out-of-stock on Zomato/Swiggy immediately — this closes the real operational gap that motivates
the whole integration (staff manually keying in aggregator orders, or selling something the
kitchen can't currently make).

## Reporting Flow

Reports are read-only aggregation queries against `Order`, `OrderItem`, `Payment`,
`InventoryTransaction`, and `Expense`, filtered by date range and other parameters. For MVP these
run as direct Prisma aggregate queries at request time (a single restaurant's data volume doesn't
justify a separate analytics store or pre-computed rollups yet). If report queries become slow at
scale, the documented next step is materialized daily-summary tables, not a new architecture.

## Why Not Over-Engineer

- No microservices — one team, one restaurant, one deploy target.
- No message queue — order/kitchen/inventory updates are handled via direct DB writes + polling;
  volume for one restaurant doesn't need async messaging.
- No GraphQL — REST-style route handlers are simpler to secure per-role and sufficient for this
  surface area.
- No separate real-time server initially — polling is simpler to build, test, and deploy, and is
  fast enough for a single restaurant's kitchen display. WebSockets are a documented upgrade path,
  not a day-one requirement.
