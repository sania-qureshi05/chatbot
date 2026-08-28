# 10 — API Architecture

## Conventions (apply to every endpoint below)

- Base path: `/api/*` (Next.js Route Handlers).
- **Auth:** every route requires a valid session except `/api/auth/login`,
  `/api/auth/forgot-password`, `/api/auth/reset-password`. Session resolved server-side from an
  HTTP-only cookie — never trust a client-sent role/user ID.
- **Authorization:** each route declares an allowed-roles list (from `03-user-roles.md`) and runs
  a shared `requireRole([...])` guard before any business logic. Failing the check returns `403`
  with no data leaked, and logs the attempt.
- **Validation:** every write request is validated on the server with a schema (e.g. Zod),
  independent of any frontend validation — frontend validation is UX only, never the source of
  truth (see `14` validation rules in the master doc).
- **Errors:** consistent shape —
  ```json
  { "error": { "code": "VALIDATION_ERROR", "message": "...", "fields": { "price": "must be > 0" } } }
  ```
  Standard codes: `VALIDATION_ERROR` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403),
  `NOT_FOUND` (404), `CONFLICT` (409 — e.g. stock would go negative, table already occupied),
  `SERVER_ERROR` (500).
- **Pagination:** list endpoints accept `?page=&pageSize=` (default 1/25) and return
  `{ data, page, pageSize, total }`.
- **Standard CRUD pattern:** most reference-data modules (Menu, Ingredients, Suppliers, Customers,
  Staff, Settings) follow the same five-endpoint shape:
  `GET /api/{resource}` (list), `GET /api/{resource}/:id` (detail),
  `POST /api/{resource}` (create), `PATCH /api/{resource}/:id` (update),
  `DELETE /api/{resource}/:id` (soft delete where applicable).
  These are listed once as a pattern below rather than repeated field-by-field for every module;
  full detail is given for the non-standard, business-logic-heavy operations (orders, payments,
  kitchen, inventory, reports) per the brief's instruction to specify all major operations.

---

## Auth

| Endpoint | Method | Roles | Notes |
|---|---|---|---|
| `/api/auth/login` | POST | — | `{ email, password }` → sets session cookie, returns `{ user }` |
| `/api/auth/logout` | POST | any authenticated | clears session |
| `/api/auth/me` | GET | any authenticated | returns current user + role |
| `/api/auth/forgot-password` | POST | — | `{ email }` → sends reset link |
| `/api/auth/reset-password` | POST | — | `{ token, newPassword }` |

## Standard-CRUD Modules (follow the pattern above)

| Resource | Base path | Roles (write) | Roles (read) |
|---|---|---|---|
| Menu Categories | `/api/menu-categories` | Owner, Manager | all |
| Menu Items | `/api/menu-items` | Owner, Manager | all |
| Menu Variants | `/api/menu-items/:id/variants` | Owner, Manager | all |
| Modifier Groups/Modifiers | `/api/menu-items/:id/modifier-groups` | Owner, Manager | all |
| Ingredients | `/api/ingredients` | Owner, Manager | Owner, Manager (Kitchen: read own-station only) |
| Suppliers | `/api/suppliers` | Owner, Manager | Owner, Manager |
| Customers | `/api/customers` | Cashier, Waiter, Manager, Owner | Cashier, Waiter, Manager, Owner |
| Staff (Users) | `/api/staff` | Owner (Manager: limited, see RBAC) | Owner, Manager |
| Table Sections/Tables | `/api/table-sections`, `/api/tables` | Owner, Manager | all except Kitchen |
| Settings | `/api/settings` | Owner only | Owner, Manager (read) |
| Reservations | `/api/reservations` | Manager, Cashier, Owner | Manager, Cashier, Owner |

## Tables (status transitions beyond plain CRUD)

| Endpoint | Method | Roles | Request | Response |
|---|---|---|---|---|
| `/api/tables/:id/status` | PATCH | Owner, Manager, Cashier, Waiter | `{ status }` | updated table; `409` if transition invalid (e.g. can't set BILLING with no active order) |

## Orders (POS)

### `POST /api/orders`
Create a new order (dine-in or takeaway).

**Roles:** Owner, Manager, Cashier, Waiter

**Request:**
```json
{
  "orderType": "DINE_IN",
  "tableId": "tbl_123",
  "customerId": null,
  "items": [
    {
      "menuItemId": "itm_1",
      "variantId": "var_2",
      "quantity": 2,
      "modifierIds": ["mod_5", "mod_9"],
      "notes": "no onion"
    }
  ]
}
```

**Response:** `201` with the created `Order` (including computed `subtotal`, `taxAmount`,
`serviceCharge`, `total`) and its `OrderItem[]`.

**Validation:** at least one item; `tableId` required if `orderType = DINE_IN` and must currently
be `AVAILABLE` or `RESERVED` (for the reserving customer); every `menuItemId`/`variantId`/
`modifierId` must exist, be active, and belong to the restaurant; `quantity >= 1`.

**Errors:** `409 CONFLICT` if the table already has an active order.

### `PATCH /api/orders/:id/items`
Add/update/remove items on an order still in `NEW`/`CONFIRMED` state (before kitchen accepts).

**Roles:** Owner, Manager, Cashier, Waiter — **Errors:** `409` if order status is past
`CONFIRMED` (use void/cancel flow instead).

### `POST /api/orders/:id/send-to-kitchen`
Transitions order `NEW → CONFIRMED`, generates the KOT, makes it visible on Kitchen Display.

**Roles:** Owner, Manager, Cashier, Waiter

### `PATCH /api/orders/:id/status`
Generic status transition (`CONFIRMED → PREPARING → READY → SERVED → COMPLETED`, or
`→ CANCELLED` / `→ HELD`). Validated against the state machine in `06-business-logic` (master doc).

**Roles:** vary by transition — Kitchen can move `CONFIRMED → PREPARING → READY`; Waiter/Cashier
can move `READY → SERVED`; Cashier/Manager/Owner can move to `COMPLETED` (implies billing done) or
`CANCELLED` (requires `reason`, always audit-logged).

### `POST /api/orders/:id/discount`
Apply a bill-level discount. **Roles:** Owner, Manager, Cashier (capped %, see RBAC notes).
**Request:** `{ type: "PERCENTAGE" | "FIXED", value: number, reason?: string }`.
**Validation:** Cashier requests above the configured cap return `403` with a message directing
to Manager/Owner approval.

### `GET /api/orders`, `GET /api/orders/:id`
List/detail. **Roles:** all except Kitchen for list (Kitchen uses `/api/kitchen/queue` instead).
Cashier's list is auto-filtered to their own shift unless Manager/Owner.

## Kitchen

| Endpoint | Method | Roles | Notes |
|---|---|---|---|
| `/api/kitchen/queue` | GET | Kitchen, Manager, Owner | Active orders (`CONFIRMED`/`PREPARING`), sorted oldest-first |
| `/api/kitchen/order-items/:id/status` | PATCH | Kitchen | `{ status: "PREPARING" \| "READY" }`; when all items on an order are `READY`, order auto-transitions to `READY` |

## Payments

### `POST /api/orders/:id/payments`
Record a payment against a finalized bill.

**Roles:** Owner, Manager, Cashier

**Request:** `{ method: "CASH" | "CARD" | "UPI" | "OTHER", amount: number, referenceNo?: string }`

**Response:** `201` with `Payment` + updated `Order.paymentStatus`
(`PAID` if cumulative payments == total, else `PARTIALLY_PAID`).

**Validation:** `amount > 0`; cumulative payments cannot exceed `Order.total` (reject overpayment
attempts — request a refund/adjustment flow instead).

### `POST /api/orders/:id/refund`
**Roles:** Owner, Manager only. `{ amount, reason }` — always audit-logged.

## Inventory

| Endpoint | Method | Roles | Notes |
|---|---|---|---|
| `/api/inventory/transactions` | GET | Owner, Manager | filter by ingredient/date/type |
| `/api/inventory/adjustments` | POST | Owner, Manager, Kitchen (wastage only) | `{ ingredientId, quantity, type: "MANUAL_ADJUSTMENT" \| "WASTAGE", reason }`; `reason` required; `409` if resulting stock would go negative and restaurant setting disallows negative stock |
| `/api/inventory/low-stock` | GET | Owner, Manager | ingredients where `currentStock < reorderThreshold` |

Sale-deduction transactions are **not** created via a public endpoint — they're generated
internally by the order-completion service when `Order.status → COMPLETED`.

## Purchases

| Endpoint | Method | Roles | Notes |
|---|---|---|---|
| `/api/purchases` | GET, POST | Owner, Manager | POST body includes `supplierId` + `items[]`; creating a purchase auto-generates `PURCHASE_IN` inventory transactions and updates `Ingredient.currentStock` + `costPerUnit` |
| `/api/purchases/:id` | GET | Owner, Manager | |

## Expenses

Standard CRUD at `/api/expenses`. **Roles:** Owner, Manager.

## Reports

| Endpoint | Method | Roles | Request (query params) | Response |
|---|---|---|---|---|
| `/api/reports/sales` | GET | Owner, Manager, Cashier (own shift) | `from, to, paymentMethod?, orderType?` | `{ revenue, orderCount, avgOrderValue, taxTotal, discountTotal }` |
| `/api/reports/menu-performance` | GET | Owner, Manager | `from, to` | best/worst sellers, revenue by item, qty sold |
| `/api/reports/inventory` | GET | Owner, Manager | `from, to?` | current stock, consumption, wastage, low-stock list |
| `/api/reports/expenses` | GET | Owner, Manager | `from, to, category?` | breakdown by category |

## Audit Log

| Endpoint | Method | Roles | Notes |
|---|---|---|---|
| `/api/audit-logs` | GET | Owner (full), Manager (own actions + operational entities) | filter by `entityType, entityId, userId, from, to` — read-only, no write endpoint (entries are created internally by services, never directly) |

## Dashboard

| Endpoint | Method | Roles | Notes |
|---|---|---|---|
| `/api/dashboard/summary` | GET | Owner, Manager, Cashier (limited) | aggregates sales overview, table status counts, kitchen queue count, low-stock count in one call to avoid N round-trips on page load |
