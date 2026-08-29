# 08 — Page Specifications

Every page in the system: route, purpose, roles, components, primary actions, and the API/DB it
depends on. Grouped by module, matching `07-ui-ux-system.md`'s navigation architecture. The four
screens that most define the product's actual UX (POS, Kitchen Display, Tables, Dashboard) get
expanded layout/interaction detail beyond the table — the rest follow the CRUD/list patterns and
universal states already defined in `07-ui-ux-system.md`, so a table entry is sufficient and
avoids repeating the same boilerplate 25 times.

## Authentication

| Page | Route | Purpose | Roles | Key Components | Primary Actions | API | DB Entities |
|---|---|---|---|---|---|---|---|
| Login | `/login` | Staff sign-in | — | Email/PIN + password fields, error banner | Submit credentials | `POST /api/auth/login` | User |
| Forgot Password | `/forgot-password` | Start reset | — | Email field | Submit | `POST /api/auth/forgot-password` | User |
| Reset Password | `/reset-password` | Complete reset | — | New password + confirm | Submit | `POST /api/auth/reset-password` | User |

## Main

| Page | Route | Purpose | Roles | Key Components | Primary Actions | API | DB Entities |
|---|---|---|---|---|---|---|---|
| Dashboard | `/dashboard` | Daily operational snapshot | Owner, Manager, Cashier (limited) | KPI cards, sales trend chart, top-selling list, alerts panel, table/kitchen summary widgets | Change date range; jump to any alert's source page | `GET /api/dashboard/summary` | Order, Payment, Ingredient, RestaurantTable |

### Dashboard — Layout & Interaction Detail
- **Layout:** header (title + date-range picker + search + notifications + user menu) → KPI card
  row (5 cards: Total Sales, Orders, AOV, Food Cost %, Gross Profit — each with a delta vs. prior
  period) → two-thirds/one-third split: Sales trend chart (left, larger) + Top Selling Items list
  (right) → Alerts panel (full width), severity-sorted, not just chronological.
- **Interactions:** clicking a KPI card deep-links to the relevant report; clicking an alert
  navigates to its source (low stock → Inventory, pending PO → Purchases); date-range picker
  re-fetches all widgets, not just the chart.
- **Responsive:** desktop = as above; tablet = KPI cards wrap to a 3+2 grid, chart/top-sellers
  stack vertically; mobile = single column, chart becomes a simplified sparkline.
- **Loading:** all widgets skeleton independently — a slow report query shouldn't block KPI cards
  from rendering.
- **Empty:** a brand-new restaurant with zero orders shows a "Get started" state pointing to Menu
  setup and Tables setup, not empty charts.

## Operations

| Page | Route | Purpose | Roles | Key Components | Primary Actions | API | DB Entities |
|---|---|---|---|---|---|---|---|
| Tables | `/tables` | Floor visibility + table-status control | Owner, Manager, Cashier, Waiter | Section tabs, color-coded table grid, +Reservation button | Tap table → start order or view active order; change status | `GET/PATCH /api/tables` | RestaurantTable, TableSection, Order |
| POS | `/pos` | Build and send an order | Owner, Manager, Cashier, Waiter | Order-type toggle, category rail, item grid, cart panel | Add items, select variant/modifiers, apply discount, send to kitchen | `POST /api/orders`, `PATCH /api/orders/:id/items` | MenuItem, MenuVariant, Modifier, Order |
| Order Detail | `/orders/:id` | Review/edit/track a single order | Owner, Manager, Cashier, Waiter (own orders) | Item list, status timeline, channel badge, action buttons | Edit items (pre-kitchen), cancel/hold, request bill | `GET /api/orders/:id`, status-transition endpoints | Order, OrderItem, Payment |
| Orders (list) | `/orders` | All orders, filterable | Owner, Manager, Cashier (own shift) | Filterable/sortable table, channel filter chip row | Filter by status/date/channel; open detail | `GET /api/orders` | Order |
| Payment | `/orders/:id/payment` | Close out a bill | Owner, Manager, Cashier | Bill summary, method selector, split/partial controls | Record payment(s), issue refund | `POST /api/orders/:id/payments`, `POST /api/orders/:id/refund` | Payment, Order |
| Receipt | `/orders/:id/receipt` | Print/share proof of payment | Owner, Manager, Cashier | Printable receipt layout | Print, (S) email/SMS | — (reads Order) | Order, OrderItem, Payment |
| Kitchen Display | `/kitchen` | Live cook queue | Kitchen, Manager, Owner | Status columns (New/Preparing/Ready), per-order cards | Accept, mark preparing/ready | `GET /api/kitchen/queue`, `PATCH /api/kitchen/order-items/:id/status` | Order, OrderItem |

### POS — Layout & Interaction Detail
- **Layout:** top bar (order-type toggle: Dine In / Takeaway / — implicitly Delivery orders don't
  originate here, they arrive via webhook and appear in Orders/Kitchen directly); left rail =
  category list; center = item grid (image, name, price); right panel = live cart (line items,
  subtotal/tax/discount/total, Send to Kitchen / Hold Order, then Bill / Split Bill / Add Note /
  Pay once items are confirmed).
- **Interactions:** tapping an item with variants/modifiers opens a quick-select popover before
  adding to cart (never silently adds the base item at the wrong price); quantity steppers inline
  in the cart; discount entry opens a small modal (type + value + reason if above the Cashier cap,
  which then requires a Manager/Owner step-up); Send to Kitchen is disabled until cart is non-empty
  and (for dine-in) a table is selected.
- **Responsive:** tablet is the primary target (see `07`); category rail becomes a horizontal
  scroll strip; cart can be a slide-over panel instead of a fixed third column on smaller tablets.
- **Empty:** item grid empty-state only occurs if a category has zero available items — shows
  "Nothing available in this category right now" rather than a blank grid, since `isAvailable`
  toggles happen mid-shift.
- **Permission state:** Waiter's cart never shows a Pay button — that control doesn't render for
  a role that can't reach the payment endpoint, consistent with the RBAC matrix.

### Tables — Layout & Interaction Detail
- **Layout:** section tabs across the top (matches `TableSection`), floor-plan-style grid below —
  each table is a card showing table number, capacity, and status color; a legend at the bottom
  (Available/Occupied/Reserved).
- **Interactions:** tapping an Available table opens "Start Order" (routes into POS with that
  table pre-selected); tapping an Occupied table opens its active Order Detail; a long-press/
  overflow menu offers manual status override (e.g. marking a table available after a walk-out,
  which should require a reason and is audit-logged).
- **Responsive:** grid reflows by section on tablet/mobile rather than trying to preserve a literal
  floor-plan layout at small sizes.

### Kitchen Display — Layout & Interaction Detail
- **Theme:** dark (see `07-ui-ux-system.md` design-principles note on kitchen ergonomics) —
  the one page that deliberately breaks from the app's default light theme.
- **Layout:** three status columns (New / Preparing / Ready), each with a count badge; cards show
  table number or channel badge (for takeaway/aggregator), items with quantity, modifiers, and
  notes prominently (notes are often the most operationally important line — never truncate them),
  KOT number, and time-since-sent.
- **Interactions:** one-tap status advance per card (Accept → Preparing → Ready); cards that have
  been in a column past a configurable threshold (e.g. 10 minutes) get a visual aging indicator
  (border color shift), not just a timestamp — a cook glancing at the board needs to see delay,
  not calculate it.
- **Responsive:** designed primary-for tablet/monitor mount (see `07`); no meaningful mobile
  layout is required — a phone is not a kitchen-display device.
- **Real-time:** polls on a short interval (per `04-system-architecture.md`); a new order arriving
  should be visually distinct for a few seconds (e.g. a brief highlight) so it isn't missed in a
  busy queue.

## Menu Management

| Page | Route | Purpose | Roles | Key Components | Primary Actions | API | DB Entities |
|---|---|---|---|---|---|---|---|
| Menu List | `/menu` | Browse/manage all items | Owner, Manager | Category-grouped table/grid, availability toggle | Edit, toggle availability, delete | `GET /api/menu-items` | MenuItem, MenuCategory |
| Add/Edit Menu Item | `/menu/items/new`, `/menu/items/:id` | Create/edit an item | Owner, Manager | Form: name, price, category, image, description | Save, add variant, add modifier group | `POST/PATCH /api/menu-items` | MenuItem, MenuVariant, ModifierGroup |
| Categories | `/menu/categories` | Organize menu structure | Owner, Manager | Sortable list | Create, rename, reorder, delete | `GET/POST/PATCH /api/menu-categories` | MenuCategory |
| Modifiers | `/menu/items/:id/modifiers` | Manage add-ons for an item | Owner, Manager | Modifier-group list with min/max select config | Create group, add modifier options | `POST /api/menu-items/:id/modifier-groups` | ModifierGroup, Modifier |
| Channel Mapping | `/settings/channel-mapping` | Map items to Zomato/Swiggy catalogs | Owner, Manager | Table: MenuItem ↔ per-channel external ID + price | Link/unlink, set channel-specific price, toggle channel availability | `/api/channel-mappings` | ChannelMenuMapping |

## Inventory

| Page | Route | Purpose | Roles | Key Components | Primary Actions | API | DB Entities |
|---|---|---|---|---|---|---|---|
| Inventory Dashboard | `/inventory` | Stock overview | Owner, Manager | Stock-value summary, low-stock list | Jump to ingredient/adjustment | `GET /api/inventory/low-stock` | Ingredient |
| Ingredients | `/inventory/ingredients` | Manage raw stock items | Owner, Manager | Table: name, unit, stock, threshold, cost | Create, edit, adjust stock | `GET/POST/PATCH /api/ingredients` | Ingredient |
| Recipes | `/menu/items/:id/recipe` | Link item → ingredients | Owner, Manager | Ingredient + quantity rows | Add/remove ingredient line | `/api/recipes` | Recipe, RecipeIngredient |
| Stock Transactions | `/inventory/transactions` | Audit trail of stock changes | Owner, Manager | Filterable table (type/date/ingredient) | View detail | `GET /api/inventory/transactions` | InventoryTransaction |
| Suppliers | `/suppliers` | Manage supplier records | Owner, Manager | Table | Create, edit, view purchase history | `/api/suppliers` | Supplier |
| Purchases | `/purchases` | Record restocking | Owner, Manager | Purchase form (supplier + line items) | Create purchase (auto stock-in) | `/api/purchases` | Purchase, PurchaseItem |

## Business

| Page | Route | Purpose | Roles | Key Components | Primary Actions | API | DB Entities |
|---|---|---|---|---|---|---|---|
| Expenses | `/expenses` | Track non-inventory cost | Owner, Manager | Table, category filter | Create, edit, delete | `/api/expenses` | Expense |
| Customers | `/customers` | Customer records | Cashier, Waiter, Manager, Owner | Table, search by phone | Create, edit, view order history | `/api/customers` | Customer |
| Staff | `/staff` | Manage accounts | Owner, Manager (limited) | Table, role badge | Create, edit role, deactivate | `/api/staff` | User |
| Reservations | `/reservations` | Table booking ahead of time | Manager, Cashier, Owner | Calendar/list view | Create, change status, seat | `/api/reservations` | Reservation |

## Analytics & Settings

| Page | Route | Purpose | Roles | Key Components | Primary Actions | API | DB Entities |
|---|---|---|---|---|---|---|---|
| Reports | `/reports` | Sales/menu/inventory/expense reports | Owner, Manager, Cashier (limited) | Report-type tabs, date-range + filters, export | Run report, export CSV | `/api/reports/*` | Order, OrderItem, InventoryTransaction, Expense |
| Settings | `/settings` | Restaurant configuration | Owner only | Profile, tax, service charge, table/section setup forms | Save | `/api/settings` | Restaurant |
| Audit Log | `/audit-log` | Accountability trail | Owner, Manager (limited) | Filterable table, before/after diff view | Filter, inspect entry | `GET /api/audit-logs` | AuditLog |

## Page Count Reconciliation

29 pages total across Auth (3), Main (1), Operations (7), Menu Management (5, including the new
Channel Mapping page), Inventory (6), Business (4), Analytics & Settings (3). This exceeds the
20-page minimum in the original brief because Channel Mapping, Orders (list, separate from Order
Detail), and Audit Log were split out as their own pages rather than folded into others — each has
a distinct enough purpose and permission boundary to deserve its own route rather than being a tab
on another page.
