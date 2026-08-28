# 07 — UI/UX System (Design System + Navigation)

## Design Principles

- **The POS should look like a POS, the KDS should look like a KDS.** No single generic dashboard
  template reused everywhere — each module's screen is shaped by what its user is doing under
  time pressure (a waiter mid-rush, a cook with greasy hands) vs. at leisure (an owner reviewing
  reports).
- **Status is always color-coded and never color-only.** Every status pill pairs color with a
  label — color-blind and print/grayscale contexts still work.
- **Server-enforced permission state is reflected in the UI, not the other way around.** A
  disabled/hidden control always mirrors what the API would actually reject.

## Colors

| Token | Usage | Example |
|---|---|---|
| `--color-primary` | Primary actions, active nav item, brand accent | Warm orange (`#F5730C`-ish) — restaurant/food-appropriate, distinct from pure "tech blue" |
| `--color-secondary` | Secondary actions, less prominent CTAs | Neutral slate |
| `--color-success` | Paid, Ready, Available, Completed | Green |
| `--color-warning` | Low stock, Pending, Preparing | Amber |
| `--color-danger` | Occupied (informational, not an error, but needs attention), Cancelled, Failed, out-of-stock | Red |
| `--color-info` | Reserved, informational badges | Blue |
| `--color-background` | App background | Off-white (light theme), near-black (KDS dark theme) |
| `--color-surface` | Cards, panels | White / dark slate on KDS |
| `--color-border` | Dividers, card borders | Light gray / low-opacity white on dark |
| `--color-text-primary` / `--color-text-secondary` | Body text / muted text | Near-black + gray / white + light gray on dark |

### Status Color Mapping (must be identical everywhere a status appears)

| Status | Color |
|---|---|
| Available (table) | `--color-success` |
| Occupied (table) | `--color-danger` |
| Reserved (table) | `--color-info` |
| Preparing (kitchen/order) | `--color-warning` |
| Ready (kitchen/order) | `--color-success` |
| Completed | `--color-secondary` (muted — it's done, not actionable) |
| Cancelled | `--color-danger`, struck-through label |
| Paid | `--color-success` |
| Pending (payment) | `--color-warning` |
| Low Stock | `--color-danger` |

## Typography

- **Font:** a clean, highly legible grotesque (e.g. Inter or similar) — restaurant staff read
  these screens quickly, often at a glance; no display/decorative fonts anywhere in the UI.
- **Scale:** `text-xs` (12px, timestamps/meta) · `text-sm` (14px, body/table cells) ·
  `text-base` (16px, default body) · `text-lg` (18px, card titles) · `text-xl`/`text-2xl`
  (24px, page titles/KPI numbers) · `text-3xl` (30px, KDS item counts — needs to read from a
  few feet away).
- **Weight:** regular for body, medium for labels/table headers, semibold for KPI numbers and
  page titles. Avoid bold-everywhere, which flattens hierarchy.

## Core Components

- **Buttons:** primary (filled, brand color), secondary (outline), destructive (filled, danger
  color, always paired with a confirm step for irreversible actions), ghost/text (low-emphasis
  actions like "Add Note").
- **Inputs:** text, number (with stepper for quantities), select, date/date-range picker,
  searchable combobox (menu item search, ingredient search).
- **Cards:** KPI card (icon + number + delta), item card (image + name + price, used in POS grid
  and Menu list), info card (Alerts, Top Selling Items).
- **Tables:** sortable columns, sticky header on scroll, row-level actions (edit/delete/view) in
  a trailing column, empty/loading states built in.
- **Tabs:** used for status filters (Kitchen: New/Preparing/Ready; Tables: All/Dine In/Reserved/
  Takeaway) — always show a count badge per tab when the underlying list is bounded and countable.
- **Modals:** confirmation modals for destructive actions, form modals for quick create (e.g.
  "Add Table" without leaving the Tables page).
- **Toasts:** success (green, auto-dismiss), error (red, stays until dismissed or reads the
  actual server error message — never a generic "something went wrong").
- **Badges:** status badges (see status color mapping), channel badges (POS/Zomato/Swiggy — see
  below), role badges (Staff list).
- **Pagination:** standard numbered pagination for reference-data lists (Menu, Customers,
  Suppliers); infinite/"load more" for live/frequently-updating lists (Kitchen queue, Orders).
- **Sidebar:** collapsible, role-aware (nav items filtered by role — paired with, never a
  substitute for, server-side route guards).
- **Navbar/Header:** page title, global search, notifications bell (Alerts), current user +
  restaurant name, restaurant switcher (disabled/hidden entirely for MVP single-restaurant scope).

### Channel Badges (new — supports Zomato/Swiggy, Must Have)

| Channel | Badge |
|---|---|
| POS (dine-in/takeaway entered by staff) | No badge, or neutral "In-house" tag — this is the default, unbadged case |
| Zomato | Red-accented badge, Zomato wordmark-style label (text only — no reproduction of Zomato's actual logo/trademark) |
| Swiggy | Orange-accented badge, "Swiggy" text label (same trademark caveat) |

Channel badges appear on: Orders list, Order detail, Kitchen Display cards, Tables (for takeaway-
equivalent aggregator orders, which don't occupy a physical table), and the Dashboard's order
breakdown.

## Responsive Behavior (applies across all pages unless a page spec says otherwise)

- **Desktop (≥1024px):** full sidebar + multi-column layouts (e.g. POS: category rail + item
  grid + cart, three columns).
- **Tablet (768–1023px):** sidebar collapses to icon-only by default, expandable; POS drops to
  two columns (item grid + cart, category rail becomes a horizontal scroll strip) — this is the
  primary target for Waiter/Cashier devices in practice.
  Kitchen Display is usually a fixed tablet/monitor mount — designed at this breakpoint as the
  primary target, not an afterthought.
- **Mobile (<768px):** sidebar becomes a bottom nav or hamburger drawer; POS/Kitchen are usable
  but not the primary target (a phone isn't the intended kitchen or counter device — this is a
  "doesn't break" requirement, not an optimization priority); Dashboard/Reports reflow to single-
  column stacked cards.

## Universal Page States

Every data-bearing page/component implements all four:

- **Loading:** skeleton placeholders matching the eventual layout shape (not a generic spinner
  for anything showing more than one item) — reduces layout shift.
- **Empty:** an explicit empty state with a clear next action (e.g. Menu with zero items shows
  "No menu items yet — Add your first item" rather than a blank table).
- **Error:** the actual server error message where safe to show, plus a retry action; never a
  silent failure.
- **Permission-denied:** for a role that can see a page exists (via a shared link, browser back-
  button, etc.) but can't act on it, show a clear "you don't have access to this" state — never a
  raw 403 or a broken-looking blank page.

## Navigation Architecture (role-aware)

```
Dashboard

Operations
├── Tables
├── POS
├── Orders            (includes channel filter: All / In-house / Zomato / Swiggy)
└── Kitchen (KDS)

Management
├── Menu
├── Inventory
├── Suppliers
├── Purchases
├── Expenses
├── Customers
├── Staff
└── Reservations

Analytics
├── Reports
├── Sales
└── Performance

Settings
└── Channel Mapping    (Zomato/Swiggy item mapping — Owner/Manager only)
```

Nav visibility by role (derived directly from `03-user-roles.md` — this list must never drift
from that matrix):

- **Owner:** everything.
- **Manager:** everything except Settings.
- **Cashier:** Dashboard (limited), Tables, POS, Orders, Customers, Reservations, Reports
  (limited).
- **Waiter:** Tables, POS, Orders (own-created only).
- **Kitchen:** Kitchen (KDS) only — no sidebar at all is a valid design choice for this role,
  given it's typically a fixed-mount tablet with one job.
