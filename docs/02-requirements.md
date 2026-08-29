# 02 — Requirements / Feature Map

Priority key: **M** = Must Have (MVP), **S** = Should Have, **F** = Future (not built now).

## Feature Hierarchy

```
Dashboard
├── Sales overview (today/week/month)
├── Live table status summary
├── Active kitchen queue summary
├── Low stock alerts
└── Quick links (New Order, Kitchen Display, Reports)

Tables
├── Table list by section
├── Table status (Available / Occupied / Reserved / Billing)
├── Assign order to table
└── Merge/split tables [S]

POS
├── Table selection (dine-in) / order-type toggle (takeaway)
├── Menu browser (category tabs, search)
├── Cart (add/remove/edit qty)
├── Variants (e.g. size) and modifiers (add-ons)
├── Item notes ("no onion")
├── Discounts (bill-level, item-level)
├── Tax + service charge (auto-calculated)
├── Send to kitchen (KOT)
└── Payment (cash/card/UPI, split, partial)

Kitchen Display
├── Live incoming order queue
├── Per-item status (New → Preparing → Ready)
├── Order aging indicator
└── Mark full order ready

Menu Management
├── Categories (CRUD, ordering)
├── Menu items (CRUD, price, image, description, availability toggle)
├── Variants (e.g. Half/Full)
├── Modifier groups + modifiers (e.g. "Toppings": +Cheese, +Extra Sauce)
└── Recipe linking (item → ingredients + quantities)

Inventory
├── Ingredients (CRUD, unit of measure, current stock, reorder threshold)
├── Recipes (per menu item/variant)
├── Stock transactions (purchase-in, sale-deduction, manual adjustment, wastage [S])
├── Low stock alerts
└── Stock valuation (current stock × cost)

Suppliers
├── Supplier CRUD (name, contact, items supplied)
└── Purchase history per supplier

Purchases
├── Create purchase order / purchase record
├── Purchase items (ingredient, qty, unit cost)
└── Auto stock-in on purchase receipt

Expenses
├── Expense CRUD (category, amount, date, note)
└── Expense categories (rent, utilities, salaries, misc.)

Customers
├── Customer CRUD (name, phone, notes)
└── Order history per customer [S]

Staff
├── Staff CRUD
├── Role assignment
└── Active/inactive toggle

Reservations [S]
├── Create reservation (customer, table, date/time, party size)
├── Reservation status (Confirmed/Seated/Cancelled/No-show)
└── Link reservation → table on arrival

Reports / Analytics
├── Sales report (by date range, payment method, order type)
├── Menu performance (best/worst sellers, revenue by item)
├── Inventory report (current stock, consumption, low stock)
├── Expense report
└── Staff performance [S]

Settings
├── Restaurant profile (name, address, GSTIN, logo)
├── Tax configuration (rate, tax-inclusive/exclusive)
├── Service charge configuration
├── Table/section setup
└── Payment method configuration

Online / Aggregator Orders [S]
├── Zomato order ingestion (partner API or order-hub webhook)
├── Swiggy order ingestion (partner API or order-hub webhook)
├── Channel menu mapping (POS item ↔ platform item, incl. per-channel pricing)
├── Accept/reject incoming order (auto or manual)
├── Status sync back to platform (Preparing/Ready/Picked up)
├── Channel badge on Orders/KDS/Tables surfaces
└── Unified reporting — aggregator sales alongside dine-in/takeaway

Audit Log
└── Immutable log: user, action, entity, before/after, timestamp
```

## Module Detail

### Dashboard
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Sales overview | At-a-glance revenue/orders | Owner, Manager | Date range | Revenue, order count, AOV | Orders, Payments | M |
| Table status summary | Floor visibility without opening Tables page | All except Kitchen | — | Counts by status | Tables | M |
| Kitchen queue summary | Ops visibility | Owner, Manager | — | Count of pending/preparing orders | Orders | S |
| Low stock alerts | Prevent stockouts | Owner, Manager | — | List of ingredients below threshold | Inventory | M |

### Tables
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Table list/status | Know what's free | Waiter, Cashier, Manager, Owner | Section filter | Tables + live status | Table, Order | M |
| Assign order | Start service at a table | Waiter | Table selection | Order linked to table, table → Occupied | Order | M |
| Merge/split | Handle large parties / walk-outs | Waiter, Cashier | Table selection | Combined/split bill | Order, Payment | S |

### POS
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Menu browse + cart | Build an order | Waiter, Cashier | Item selections, qty | Cart state | MenuItem, Category | M |
| Variants/modifiers | Correct item configuration | Waiter, Cashier | Selected variant/modifiers | Priced cart line | MenuVariant, Modifier | M |
| Send to kitchen | Notify kitchen | Waiter, Cashier | Confirmed cart | KOT, Order status → Confirmed | Order, KitchenDisplay | M |
| Discounts | Promotions, corrections | Cashier, Manager | Discount type/value | Adjusted total | Order | M |
| Tax/service charge | Legal + house calculation | System | Settings config | Line + total tax | Settings | M |
| Payment | Close the sale | Cashier | Method, amount | Payment record, Order → Completed | Payment, Order | M |

### Kitchen Display
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Live queue | Know what to cook next | Kitchen | — | Ordered list of pending items | Order, OrderItem | M |
| Status update | Communicate progress | Kitchen | Status tap | OrderItem/Order status change | Order | M |
| Aging indicator | Flag delays | Kitchen, Manager | — | Time-since-sent per order | Order.createdAt | S |

### Menu Management
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Categories | Organize menu | Owner, Manager | Name, order | Category list | — | M |
| Items | Sellable products | Owner, Manager | Name, price, category, image | MenuItem | Category | M |
| Variants | Size/type pricing | Owner, Manager | Variant name, price delta | MenuVariant | MenuItem | M |
| Modifiers | Add-ons | Owner, Manager | Modifier group, options, price | Modifier(Group) | MenuItem | M |
| Recipe linking | Enable auto stock deduction | Owner, Manager | Ingredient + qty per item | Recipe | Ingredient | M |

### Inventory
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Ingredients | Track raw stock | Owner, Manager | Name, unit, threshold | Ingredient | — | M |
| Stock deduction | Reflect real consumption | System | Completed order | InventoryTransaction | Recipe, Order | M |
| Manual adjustment | Correct counts | Owner, Manager, Kitchen (limited) | Ingredient, delta, reason | InventoryTransaction | Ingredient | M |
| Wastage tracking | Accurate loss accounting | Manager, Kitchen | Ingredient, qty, reason | InventoryTransaction | Ingredient | S |
| Low stock alert | Trigger reorder | System | Threshold config | Alert/flag | Ingredient | M |

### Suppliers & Purchases
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Supplier CRUD | Know who supplies what | Owner, Manager | Name, contact | Supplier | — | M |
| Purchase entry | Restock + cost tracking | Owner, Manager | Supplier, items, qty, cost | Purchase, PurchaseItem | Supplier, Ingredient | M |
| Auto stock-in | Keep stock accurate | System | Purchase receipt | InventoryTransaction | Purchase | M |

### Expenses
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Expense entry | Track non-inventory cost | Owner, Manager | Category, amount, date | Expense | — | M |

### Customers
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Customer CRUD | Contact + repeat-order convenience | Cashier, Manager, Owner | Name, phone | Customer | — | M |
| Order history | Understand repeat customers | Manager, Owner | Customer ID | List of past orders | Order | S |

### Staff
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Staff CRUD | Manage accounts | Owner, Manager (limited) | Name, role, credentials | User | Role | M |
| Deactivate | Revoke access on exit | Owner, Manager | Staff selection | User.isActive = false | User | M |

### Reservations
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Create reservation | Hold a table | Manager, Cashier | Customer, table, time, party size | Reservation | Customer, Table | S |
| Status tracking | Manage no-shows/seating | Manager, Cashier | Status change | Reservation.status | Reservation | S |

### Reports / Analytics
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Sales report | Revenue visibility | Owner, Manager, (limited) Cashier | Date range, filters | Aggregated sales data | Order, Payment | M |
| Menu performance | Optimize menu | Owner, Manager | Date range | Best/worst sellers | OrderItem | M |
| Inventory report | Stock + consumption visibility | Owner, Manager | Date range | Stock levels, usage | InventoryTransaction | M |
| Expense report | Cost visibility | Owner, Manager | Date range | Expense breakdown | Expense | M |

### Settings
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Restaurant profile | Branding, legal info | Owner | Name, address, GSTIN | Restaurant record | — | M |
| Tax config | Correct billing | Owner | Rate, inclusive/exclusive | Settings | — | M |
| Table/section setup | Match physical layout | Owner, Manager | Section + table names | Table, TableSection | — | M |

### Audit Log
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Action logging | Accountability | System (all roles trigger it) | Any sensitive write | AuditLog entry | All entities | M |

### Online / Aggregator Orders
| Feature | Purpose | User | Inputs | Outputs | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Order ingestion | Bring Zomato/Swiggy orders into the same pipeline as walk-in orders | System | Platform webhook/API payload | Order (source = ZOMATO/SWIGGY) | Order, external partner access | S |
| Channel menu mapping | Match our MenuItem to the platform's listed item | Owner, Manager | Platform item ID/name | ChannelMenuMapping | MenuItem, external catalog | S |
| Accept/reject | Confirm kitchen can fulfill | Cashier, Manager, Owner | Tap accept/reject | Order status, platform ack | Order, external API | S |
| Status sync | Keep customer-facing status accurate on the platform | System | Internal order status change | Platform status update call | Order, external API | S |
| Channel badge | Let staff see at a glance where an order came from | All (view) | — | Visual tag on Orders/KDS/Tables | Order.source | S |
