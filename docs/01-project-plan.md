# 01 — Project Plan

## 1. Problem

A single independent restaurant currently runs on a mix of manual processes and/or a generic POS
that doesn't fit how the kitchen, front-of-house, and back-office actually work together. The
specific problems this system solves:

- **Order accuracy & speed** — orders taken on paper or verbally get lost or garbled between
  waiter → kitchen → cashier.
- **Table visibility** — no real-time view of which tables are free, occupied, or waiting on a bill.
- **Billing errors** — manual tax/discount/service-charge math introduces mistakes and disputes.
- **Inventory blindness** — stock isn't tied to sales, so the owner doesn't know true consumption,
  wastage, or when to reorder until it's a crisis.
- **No unified reporting** — sales, expenses, and inventory live in separate books (or nowhere),
  so the owner can't see actual profitability.
- **No accountability trail** — no record of who voided an order, changed a price, or adjusted stock.

## 2. Target Users

| Role | Who they are | Primary need |
|---|---|---|
| Owner/Admin | Restaurant owner or general manager | Full visibility + control, reporting, settings |
| Manager | Shift/floor manager | Day-to-day operations, staff, reports (no system settings) |
| Cashier | Front counter / billing staff | Fast, accurate order entry and payment collection |
| Waiter | Floor staff taking table orders | Fast table + order management, minimal friction |
| Kitchen Staff | Cooks / kitchen counter | Clear queue of what to cook, in what order, with what modifiers |

## 3. Core Objectives

1. Every order (dine-in or takeaway) is captured digitally and reaches the kitchen instantly.
2. Table state is always accurate and visible to whoever needs it.
3. Billing (tax, discount, service charge, rounding) is calculated the same way every time —
   never manually.
4. Every sale that includes a recipe-tracked item deducts the correct ingredient quantities from
   inventory automatically.
5. Owner/Manager can see sales, inventory, and expense data without asking anyone or reconciling
   notebooks.
6. Every permission-sensitive action is enforced server-side, not just hidden in the UI.
7. The system is auditable — who did what, when.

## 4. MVP Scope

Scope creep is the biggest risk on a project shaped like this one. The line below is deliberate
and should be defended during development.

### Must Have (MVP — required for the restaurant to actually run on this system)

- Auth + role-based access (Owner, Manager, Cashier, Waiter, Kitchen)
- Table management (sections, table status)
- Menu (categories, items, variants, modifiers/add-ons)
- POS: dine-in + takeaway order creation, cart, modifiers, item notes
- Kitchen Display: live order queue, status updates (New → Preparing → Ready)
- Billing: subtotal/tax/discount/service-charge/round-off calculation, order → bill
- Payments: record payment (cash / card / UPI), mark bill paid, partial payment
- Basic inventory: ingredients, recipes linking menu items to ingredients, automatic stock
  deduction on order completion, manual stock adjustment
- Suppliers + Purchases: add stock via purchase, update ingredient cost
- Expenses: record non-inventory expenses
- Customers: basic customer record (name, phone) attached to orders
- Staff management: create/deactivate staff accounts, assign roles
- Core reports: sales (by date/payment method/order type), menu performance, current inventory
  levels, low-stock list
- Audit log for sensitive actions (price changes, voids, refunds, stock adjustments)
- Restaurant settings: tax rates, service charge, restaurant profile, table/section setup
- **Zomato/Swiggy order aggregation (Must Have, confirmed)** — orders from both platforms ingest
  into the same Orders/Kitchen pipeline as dine-in/takeaway, with channel badges, per-channel menu
  mapping, status sync back to the platform, and unified reporting. See
  `04-system-architecture.md` for the ingestion flow and `06-database-schema.md` for
  `Order.source`/`ChannelMenuMapping`.
  **Launch-critical caveat:** this feature has a real external dependency — approval as a POS
  partner on Zomato and Swiggy (or onboarding through a middleware/order-hub provider), which is
  a business/legal process outside engineering's control and can take longer than the engineering
  work itself. Because it's now Must Have, **partner applications should start in parallel with
  Milestone 1**, not after the engineering roadmap reaches that milestone — see
  `11-development-roadmap.md` Milestone 9.5 and the risk note there. If approval is delayed past
  the rest of MVP being ready, that becomes the actual launch-date driver, not engineering velocity.

### Should Have (important, but can ship shortly after MVP without blocking launch)

- Reservations (table booking ahead of time)
- Discounts as a first-class configurable entity (coupon codes, item-level vs bill-level rules)
- Split billing / merge tables
- Printable/KOT (kitchen order ticket) formatting and receipt printing
- Advanced analytics (trends, comparisons, forecasting)
- Wastage tracking as a distinct inventory transaction type
- Customer order history / basic loyalty tracking

### Future (explicitly NOT built in the initial system — do not build these now)

- Online ordering / customer-facing ordering app (our own branded ordering site — distinct from
  accepting orders that originate on Zomato/Swiggy, which is now Should Have, above)
- Multi-restaurant / multi-branch support
- Loyalty points / rewards program
- SMS/WhatsApp notifications
- Offline-first architecture with full sync (see `13-deployment-plan.md` for the practical
  fallback plan instead)
- Native mobile apps (responsive web is sufficient initially)

## 5. Success Criteria for MVP

- A waiter can seat a table, take an order with modifiers, and send it to the kitchen in under
  60 seconds.
- Kitchen sees new orders in real time without refreshing.
- A cashier can close a bill (tax + discount + service charge computed automatically) and record
  payment in under 3 clicks after items are finalized.
- Stock levels update automatically after every completed order that includes recipe-tracked items.
- Owner can view a sales report for any date range without touching the database directly.
- No page or API route grants access beyond what a role's RBAC matrix (`03-user-roles.md`) allows,
  verified server-side.
