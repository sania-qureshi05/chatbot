# 05 — Database Architecture

## Entity List

Restaurant, User, Role, TableSection, RestaurantTable, MenuCategory, MenuItem, MenuVariant,
ModifierGroup, Modifier, Order, OrderItem, OrderItemModifier, Payment, Reservation, Customer,
Ingredient, Recipe, RecipeIngredient, InventoryTransaction, Supplier, Purchase, PurchaseItem,
Expense, AuditLog.

(Field-level detail for every entity is in `06-database-schema.md`. This document covers *why*
each relationship exists.)

## Key Relationships and Why They Exist

- **Restaurant → everything** — every major entity (User, Table, MenuItem, Order, Ingredient...)
  belongs to a `restaurantId`. Even though MVP is single-restaurant, scoping every table by
  restaurant now means multi-branch support later (explicitly a Future item) is a filter change,
  not a schema rewrite.

- **User → Role** — roles are a fixed enum for MVP (Owner, Manager, Cashier, Waiter, Kitchen)
  rather than a fully dynamic permissions table, matching the "do not over-engineer" principle. A
  `Role` reference field keeps the door open to a permissions table later without a breaking change.

- **RestaurantTable → TableSection** — tables are grouped into sections (e.g. "Patio", "Main
  Hall") because real floor plans are organized that way, and the Tables page needs to filter/group
  by section.

- **RestaurantTable → Order** — an active order is linked to a table for dine-in service; this is
  what drives the table's live status (see `06` business logic doc for the state machine). A table
  can have at most one *active* order at a time (enforced in business logic, not just DB
  constraint, since "active" is a status condition).

- **MenuItem → MenuCategory** — items must belong to a category for menu browsing/organization.

- **MenuItem → MenuVariant** — variants (e.g. Half/Full, Regular/Large) are *price-affecting*
  options of the same base item, modeled separately from modifiers because they're usually
  mutually exclusive (pick one) rather than additive.

- **MenuItem → ModifierGroup → Modifier** — modifiers are additive add-ons (e.g. "+Extra Cheese"),
  grouped (e.g. "Toppings", "Spice Level") so the UI can render them as a coherent set with its own
  rules (e.g. min/max selectable).

- **Order → OrderItem → OrderItemModifier** — an order is a container; each line item captures the
  menu item, chosen variant, quantity, and price *at the time of order* (denormalized price
  snapshot — menu prices can change later without altering historical order totals). Each order
  item's chosen modifiers are captured the same way.

- **Order → Payment** — one order can have multiple payment records (split payment, partial
  payment then final settlement), so this is one-to-many, not one-to-one.

- **Order → Customer** (optional) — orders can be anonymous walk-ins; the FK is nullable.

- **MenuItem/MenuVariant → Recipe → RecipeIngredient → Ingredient** — this chain is what makes
  automatic stock deduction possible. A `Recipe` belongs to a specific sellable unit (item or
  item+variant), and lists the ingredients + quantities consumed per unit sold.

- **Ingredient → InventoryTransaction** — every stock change (sale deduction, purchase-in, manual
  adjustment, wastage) is an immutable transaction row. `Ingredient.currentStock` is maintained as
  a running total *derived from* these transactions (updated transactionally when a transaction is
  written), so there's always a full audit trail of how stock got to its current value — never a
  bare mutable counter with no history.

- **Supplier → Purchase → PurchaseItem → Ingredient** — a purchase is one order from one supplier
  containing multiple ingredient line items; receiving a purchase generates `InventoryTransaction`
  rows (type `PURCHASE_IN`) for each `PurchaseItem`.

- **AuditLog → User + polymorphic entity reference** — logs who did what to which record, storing
  a before/after snapshot (JSON) rather than one column per possible entity, since the set of
  auditable actions spans many entity types.

## Soft Deletion Strategy

- **Soft-deleted (never hard-deleted):** `MenuItem`, `MenuCategory`, `Ingredient`, `Customer`,
  `User`, `Supplier` — these are referenced by historical records (past orders, past inventory
  transactions, past purchases). Deleting them would corrupt historical reports. Use a `deletedAt`
  timestamp + `isActive` flag; all normal queries filter `deletedAt IS NULL`.
- **Never deletable, ever (hard or soft):** `Order`, `OrderItem`, `Payment`, `InventoryTransaction`,
  `AuditLog` — these are the financial/audit record. "Deleting" an order is modeled as a `CANCELLED`
  or `REFUNDED` status, not a row deletion.
- **Hard-deletable:** `TableSection`, `RestaurantTable`, `ModifierGroup`/`Modifier`,
  `MenuVariant`, `Reservation` (if cancelled and never linked to an order) — configuration-only
  data with no historical dependency, though soft-delete is still acceptable if simpler to
  implement uniformly.

## ER Diagram

```mermaid
erDiagram
    RESTAURANT ||--o{ USER : employs
    RESTAURANT ||--o{ RESTAURANT_TABLE : has
    RESTAURANT ||--o{ MENU_CATEGORY : has
    RESTAURANT ||--o{ INGREDIENT : has

    TABLE_SECTION ||--o{ RESTAURANT_TABLE : contains
    RESTAURANT_TABLE ||--o{ ORDER : hosts

    MENU_CATEGORY ||--o{ MENU_ITEM : contains
    MENU_ITEM ||--o{ MENU_VARIANT : has
    MENU_ITEM ||--o{ MODIFIER_GROUP : has
    MODIFIER_GROUP ||--o{ MODIFIER : contains
    MENU_ITEM ||--o| RECIPE : "linked via"
    RECIPE ||--o{ RECIPE_INGREDIENT : lists
    RECIPE_INGREDIENT }o--|| INGREDIENT : references

    CUSTOMER ||--o{ ORDER : places
    ORDER ||--o{ ORDER_ITEM : contains
    ORDER_ITEM }o--|| MENU_ITEM : references
    ORDER_ITEM ||--o{ ORDER_ITEM_MODIFIER : has
    ORDER ||--o{ PAYMENT : "settled by"

    CUSTOMER ||--o{ RESERVATION : books
    RESTAURANT_TABLE ||--o{ RESERVATION : "reserved for"

    SUPPLIER ||--o{ PURCHASE : fulfills
    PURCHASE ||--o{ PURCHASE_ITEM : contains
    PURCHASE_ITEM }o--|| INGREDIENT : references

    INGREDIENT ||--o{ INVENTORY_TRANSACTION : "tracked by"
    ORDER ||--o{ INVENTORY_TRANSACTION : triggers

    USER ||--o{ AUDIT_LOG : performs
    USER ||--o{ ORDER : "creates/serves"
```
