# 03 — User Roles & Permissions

## Roles

- **Owner/Admin** — Full access, including settings, staff management, and financial data.
- **Manager** — Full operational access + reporting; cannot change system settings or delete
  audit logs.
- **Cashier** — POS, orders, billing, payments; read-only visibility into limited reports (their
  own shift's sales).
- **Waiter** — Tables and order creation/editing (pre-payment); no billing/payment access.
- **Kitchen** — Kitchen Display only; can adjust ingredient stock for wastage they cause, nothing else.

## Enforcement Rule

Every permission below is enforced **server-side** on every API route, independent of what the
UI shows or hides. The frontend hiding a button is a UX convenience only — it is never the
security boundary. See `10-api-architecture.md` and `22` (security, in the master doc) for the
middleware pattern.

## RBAC Matrix

| Feature / Action | Owner | Manager | Cashier | Waiter | Kitchen |
|---|---|---|---|---|---|
| Dashboard | ✓ | ✓ | Limited (own shift) | No | No |
| Tables — view | ✓ | ✓ | ✓ | ✓ | No |
| Tables — assign/change status | ✓ | ✓ | ✓ | ✓ | No |
| POS — create order | ✓ | ✓ | ✓ | ✓ | No |
| POS — apply discount | ✓ | ✓ | Limited (capped %) | No | No |
| POS — void item/order | ✓ | ✓ | Limited (needs reason) | No | No |
| Payments — record | ✓ | ✓ | ✓ | No | No |
| Payments — refund | ✓ | ✓ | No | No | No |
| Kitchen Display — view/update | ✓ | ✓ | No | No | ✓ |
| Menu — view | ✓ | ✓ | ✓ | ✓ | ✓ |
| Menu — create/edit/delete | ✓ | ✓ | No | No | No |
| Inventory — view | ✓ | ✓ | No | No | Limited (own station's ingredients) |
| Inventory — adjust stock | ✓ | ✓ | No | No | Limited (wastage only, with reason) |
| Suppliers/Purchases | ✓ | ✓ | No | No | No |
| Expenses | ✓ | ✓ | No | No | No |
| Customers — view/create | ✓ | ✓ | ✓ | ✓ | No |
| Staff — manage | ✓ | Limited (no Owner/Manager accounts) | No | No | No |
| Reservations | ✓ | ✓ | ✓ | No | No |
| Reports — sales/menu/inventory | ✓ | ✓ | Limited (own shift sales) | No | No |
| Reports — expenses/P&L | ✓ | ✓ | No | No | No |
| Settings (tax, tables, profile) | ✓ | No | No | No | No |
| Audit log — view | ✓ | Limited (own actions + operational) | No | No | No |

## Notes on "Limited"

- **Cashier + Dashboard/Reports:** scoped to their own shift's transactions only — no full
  restaurant financials.
- **Cashier + discount/void:** allowed up to a configurable cap (e.g. 10%) set in Settings by the
  Owner; anything above that requires Manager/Owner approval (a step-up action, not a role change).
- **Manager + Staff:** can create/edit Cashier, Waiter, Kitchen accounts; cannot create another
  Manager or Owner account, and cannot change an Owner's role.
- **Kitchen + Inventory:** can only log wastage for ingredients used at their station, always with
  a required reason field — never arbitrary stock edits.

## Authentication Requirement

All routes require an authenticated session except `/login`, `/forgot-password`, and
`/reset-password`. Role is resolved server-side from the session/JWT on every request — never
trusted from client-sent data.
