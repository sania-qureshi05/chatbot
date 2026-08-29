# 06 — Database Schema

Written in Prisma schema syntax since it's the ORM chosen in `04-system-architecture.md` — this
doubles as the near-final `schema.prisma` reference. Every model implicitly has `id`, `createdAt`,
`updatedAt` unless noted. Enums are declared once at the top and reused.

## Enums

```prisma
enum RoleName {
  OWNER
  MANAGER
  CASHIER
  WAITER
  KITCHEN
}

enum TableStatus {
  AVAILABLE
  OCCUPIED
  RESERVED
  BILLING
}

enum OrderType {
  DINE_IN
  TAKEAWAY
}

enum OrderStatus {
  NEW
  CONFIRMED
  PREPARING
  READY
  SERVED
  COMPLETED
  CANCELLED
  HELD
}

enum PaymentStatus {
  PENDING
  PARTIALLY_PAID
  PAID
  REFUNDED
  FAILED
}

enum PaymentMethod {
  CASH
  CARD
  UPI
  OTHER
}

enum InventoryTxnType {
  PURCHASE_IN
  SALE_DEDUCTION
  MANUAL_ADJUSTMENT
  WASTAGE
}

enum DiscountType {
  PERCENTAGE
  FIXED
}

enum ReservationStatus {
  CONFIRMED
  SEATED
  CANCELLED
  NO_SHOW
}

enum OrderSource {
  POS          // dine-in/takeaway entered directly by staff
  ZOMATO
  SWIGGY
}
```

## Core / Identity

```prisma
model Restaurant {
  id        String   @id @default(cuid())
  name      String
  address   String?
  gstin     String?
  taxRate   Decimal  @db.Decimal(5, 2)      // e.g. 5.00 = 5%
  taxInclusive Boolean @default(false)
  serviceChargeRate Decimal? @db.Decimal(5, 2)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  users      User[]
  tables     RestaurantTable[]
  categories MenuCategory[]
  ingredients Ingredient[]
}

model User {
  id           String   @id @default(cuid())
  restaurantId String
  name         String
  email        String?  @unique
  phone        String?
  passwordHash String
  role         RoleName
  isActive     Boolean  @default(true)
  deletedAt    DateTime?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  restaurant   Restaurant @relation(fields: [restaurantId], references: [id])
  ordersCreated Order[]   @relation("OrderCreatedBy")
  auditLogs    AuditLog[]

  @@index([restaurantId, role])
}
```
*Notes:* `email` unique because it's the login identifier (a PIN-based alternative would use a
separate unique `pin` field per restaurant instead — pick one at implementation time). Soft delete
via `deletedAt`; `isActive` is the day-to-day toggle (e.g. suspended without full deactivation).

## Tables

```prisma
model TableSection {
  id           String @id @default(cuid())
  restaurantId String
  name         String              // "Main Hall", "Patio"

  tables RestaurantTable[]

  @@unique([restaurantId, name])
}

model RestaurantTable {
  id           String      @id @default(cuid())
  restaurantId String
  sectionId    String
  name         String              // "T1", "T12"
  capacity     Int
  status       TableStatus @default(AVAILABLE)
  deletedAt    DateTime?

  restaurant Restaurant   @relation(fields: [restaurantId], references: [id])
  section    TableSection @relation(fields: [sectionId], references: [id])
  orders     Order[]
  reservations Reservation[]

  @@unique([restaurantId, name])
  @@index([restaurantId, status])
}
```

## Menu

```prisma
model MenuCategory {
  id           String  @id @default(cuid())
  restaurantId String
  name         String
  sortOrder    Int     @default(0)
  deletedAt    DateTime?

  restaurant Restaurant @relation(fields: [restaurantId], references: [id])
  items      MenuItem[]

  @@unique([restaurantId, name])
}

model MenuItem {
  id           String   @id @default(cuid())
  restaurantId String
  categoryId   String
  name         String
  description  String?
  basePrice    Decimal  @db.Decimal(10, 2)
  imageUrl     String?
  isAvailable  Boolean  @default(true)
  deletedAt    DateTime?

  category  MenuCategory    @relation(fields: [categoryId], references: [id])
  variants  MenuVariant[]
  modifierGroups ModifierGroup[]
  recipes   Recipe[]
  orderItems OrderItem[]

  @@index([restaurantId, categoryId])
  @@index([restaurantId, isAvailable])
}

model MenuVariant {
  id         String  @id @default(cuid())
  menuItemId String
  name       String            // "Half", "Full"
  priceDelta Decimal @db.Decimal(10, 2) @default(0)  // added to basePrice
  deletedAt  DateTime?

  menuItem MenuItem @relation(fields: [menuItemId], references: [id])
  recipes  Recipe[]
  orderItems OrderItem[]

  @@unique([menuItemId, name])
}

model ModifierGroup {
  id         String  @id @default(cuid())
  menuItemId String
  name       String            // "Toppings", "Spice Level"
  minSelect  Int     @default(0)
  maxSelect  Int     @default(1)

  menuItem  MenuItem   @relation(fields: [menuItemId], references: [id])
  modifiers Modifier[]
}

model Modifier {
  id              String  @id @default(cuid())
  modifierGroupId String
  name            String            // "Extra Cheese"
  priceDelta      Decimal @db.Decimal(10, 2) @default(0)

  group ModifierGroup @relation(fields: [modifierGroupId], references: [id])
  orderItemModifiers OrderItemModifier[]
}
```

## Aggregator Channel Mapping

```prisma
model ChannelMenuMapping {
  id              String      @id @default(cuid())
  restaurantId    String
  menuItemId      String
  channel         OrderSource               // ZOMATO or SWIGGY
  externalItemId  String                    // the platform's item/catalog ID
  channelPrice    Decimal?    @db.Decimal(10, 2)   // optional per-channel price (commission-adjusted)
  isActive        Boolean     @default(true)

  menuItem MenuItem @relation(fields: [menuItemId], references: [id])

  @@unique([channel, externalItemId])
  @@index([restaurantId, menuItemId])
}
```
*Purpose:* lets one internal `MenuItem` map to different item IDs (and optionally different,
commission-adjusted prices) per delivery channel, and lets `isActive = false` mark an item
out-of-stock on that channel without touching the base menu.

## Orders & Billing

```prisma
model Order {
  id            String        @id @default(cuid())
  restaurantId  String
  tableId       String?                       // null for takeaway
  customerId    String?
  createdById   String                        // User who created the order
  orderType     OrderType
  source        OrderSource   @default(POS)
  externalOrderId String?                       // platform's order ID, when source != POS
  externalRaw   Json?                           // raw webhook/API payload, kept for reconciliation/debugging
  status        OrderStatus   @default(NEW)
  subtotal      Decimal       @db.Decimal(10, 2) @default(0)
  discountType  DiscountType?
  discountValue Decimal?      @db.Decimal(10, 2)
  taxAmount     Decimal       @db.Decimal(10, 2) @default(0)
  serviceCharge Decimal       @db.Decimal(10, 2) @default(0)
  roundOff      Decimal       @db.Decimal(6, 2)  @default(0)
  total         Decimal       @db.Decimal(10, 2) @default(0)
  paymentStatus PaymentStatus @default(PENDING)
  notes         String?
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt

  table      RestaurantTable? @relation(fields: [tableId], references: [id])
  customer   Customer?        @relation(fields: [customerId], references: [id])
  createdBy  User             @relation("OrderCreatedBy", fields: [createdById], references: [id])
  items      OrderItem[]
  payments   Payment[]
  inventoryTransactions InventoryTransaction[]

  @@index([restaurantId, status])
  @@index([restaurantId, createdAt])
  @@index([tableId, status])
  @@unique([source, externalOrderId])   // prevents double-ingesting the same platform order on webhook retry
}
```
*Note:* `subtotal`/`taxAmount`/`total` etc. are **persisted**, not computed on read — they're the
system-of-record for a completed sale (see `15` calculations doc in the master plan). They're
recalculated by the service layer on every cart mutation until the order is finalized.

```prisma
model OrderItem {
  id            String  @id @default(cuid())
  orderId       String
  menuItemId    String
  variantId     String?
  quantity      Int
  unitPrice     Decimal @db.Decimal(10, 2)     // price snapshot at order time
  notes         String?
  status        OrderStatus @default(NEW)      // per-item kitchen status subset (NEW/PREPARING/READY/SERVED)

  order    Order       @relation(fields: [orderId], references: [id])
  menuItem MenuItem    @relation(fields: [menuItemId], references: [id])
  variant  MenuVariant? @relation(fields: [variantId], references: [id])
  modifiers OrderItemModifier[]

  @@index([orderId])
}

model OrderItemModifier {
  id          String  @id @default(cuid())
  orderItemId String
  modifierId  String
  priceDelta  Decimal @db.Decimal(10, 2)       // snapshot, in case modifier price changes later

  orderItem OrderItem @relation(fields: [orderItemId], references: [id])
  modifier  Modifier  @relation(fields: [modifierId], references: [id])
}

model Payment {
  id            String        @id @default(cuid())
  orderId       String
  method        PaymentMethod
  amount        Decimal       @db.Decimal(10, 2)
  status        PaymentStatus @default(PAID)
  referenceNo   String?                       // card/UPI transaction ref
  createdAt     DateTime      @default(now())

  order Order @relation(fields: [orderId], references: [id])

  @@index([orderId])
}
```

## Customers & Reservations

```prisma
model Customer {
  id           String  @id @default(cuid())
  restaurantId String
  name         String
  phone        String?
  notes        String?
  deletedAt    DateTime?

  orders       Order[]
  reservations Reservation[]

  @@unique([restaurantId, phone])
}

model Reservation {
  id           String             @id @default(cuid())
  restaurantId String
  customerId   String
  tableId      String?
  partySize    Int
  reservedFor  DateTime
  status       ReservationStatus  @default(CONFIRMED)
  notes        String?

  customer Customer         @relation(fields: [customerId], references: [id])
  table    RestaurantTable? @relation(fields: [tableId], references: [id])

  @@index([restaurantId, reservedFor])
}
```

## Inventory

```prisma
model Ingredient {
  id               String  @id @default(cuid())
  restaurantId     String
  name             String
  unit             String            // "g", "ml", "pcs"
  currentStock     Decimal @db.Decimal(12, 3) @default(0)
  reorderThreshold Decimal @db.Decimal(12, 3) @default(0)
  costPerUnit      Decimal @db.Decimal(10, 4) @default(0)
  deletedAt        DateTime?

  restaurant Restaurant @relation(fields: [restaurantId], references: [id])
  recipeLines RecipeIngredient[]
  purchaseItems PurchaseItem[]
  transactions InventoryTransaction[]

  @@unique([restaurantId, name])
  @@index([restaurantId, currentStock])
}

model Recipe {
  id          String  @id @default(cuid())
  menuItemId  String
  variantId   String?             // null = applies to base item

  menuItem MenuItem     @relation(fields: [menuItemId], references: [id])
  variant  MenuVariant? @relation(fields: [variantId], references: [id])
  lines    RecipeIngredient[]

  @@unique([menuItemId, variantId])
}

model RecipeIngredient {
  id           String  @id @default(cuid())
  recipeId     String
  ingredientId String
  quantity     Decimal @db.Decimal(12, 3)   // consumed per 1 unit sold

  recipe     Recipe     @relation(fields: [recipeId], references: [id])
  ingredient Ingredient @relation(fields: [ingredientId], references: [id])

  @@unique([recipeId, ingredientId])
}

model InventoryTransaction {
  id           String            @id @default(cuid())
  restaurantId String
  ingredientId String
  type         InventoryTxnType
  quantity     Decimal           @db.Decimal(12, 3)  // signed: + for in, - for out
  orderId      String?                               // set when type = SALE_DEDUCTION
  purchaseItemId String?                              // set when type = PURCHASE_IN
  reason       String?                               // required for MANUAL_ADJUSTMENT / WASTAGE
  createdById  String
  createdAt    DateTime          @default(now())

  ingredient Ingredient @relation(fields: [ingredientId], references: [id])
  order      Order?     @relation(fields: [orderId], references: [id])

  @@index([restaurantId, ingredientId, createdAt])
}
```

## Suppliers & Purchases

```prisma
model Supplier {
  id           String  @id @default(cuid())
  restaurantId String
  name         String
  contactName  String?
  phone        String?
  deletedAt    DateTime?

  purchases Purchase[]

  @@unique([restaurantId, name])
}

model Purchase {
  id           String   @id @default(cuid())
  restaurantId String
  supplierId   String
  purchaseDate DateTime @default(now())
  totalAmount  Decimal  @db.Decimal(10, 2) @default(0)
  createdById  String

  supplier Supplier       @relation(fields: [supplierId], references: [id])
  items    PurchaseItem[]

  @@index([restaurantId, purchaseDate])
}

model PurchaseItem {
  id           String  @id @default(cuid())
  purchaseId   String
  ingredientId String
  quantity     Decimal @db.Decimal(12, 3)
  unitCost     Decimal @db.Decimal(10, 4)

  purchase   Purchase   @relation(fields: [purchaseId], references: [id])
  ingredient Ingredient @relation(fields: [ingredientId], references: [id])
}
```

## Expenses

```prisma
model Expense {
  id           String   @id @default(cuid())
  restaurantId String
  category     String            // "Rent", "Utilities", "Salaries", "Misc"
  amount       Decimal  @db.Decimal(10, 2)
  note         String?
  expenseDate  DateTime @default(now())
  createdById  String

  @@index([restaurantId, expenseDate])
}
```

## Audit Log

```prisma
model AuditLog {
  id         String   @id @default(cuid())
  userId     String
  action     String            // "PRICE_CHANGE", "ORDER_VOID", "STOCK_ADJUST", ...
  entityType String            // "MenuItem", "Order", "Ingredient", ...
  entityId   String
  before     Json?
  after      Json?
  createdAt  DateTime @default(now())

  user User @relation(fields: [userId], references: [id])

  @@index([entityType, entityId])
  @@index([userId, createdAt])
}
```

## Cross-Cutting Notes

- **Money fields** are `Decimal`, never `Float` — see the calculations doc for why (floating-point
  currency bugs are explicitly called out as a risk to avoid).
- **Multi-tenancy readiness:** every top-level model carries `restaurantId` even in a single-
  restaurant deployment, so a future multi-branch upgrade is a query-scoping change, not a schema
  migration.
- **Historical integrity:** `OrderItem.unitPrice` and `OrderItemModifier.priceDelta` are snapshots,
  not live references to current menu prices — a past order's total must never change because
  someone edited today's menu.
- **Indexes** are placed on the columns every list/filter screen will query by: status + date
  range combinations for Orders, restaurant + status for Tables, restaurant + stock level for
  Ingredients.
