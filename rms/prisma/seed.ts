/**
 * Seeds the demo restaurant from rms-demo.jsx's SEED() data, plus ~13 days of
 * completed historical orders (with real payments and inventory deductions) so
 * Dashboard/Reports aren't empty. Safe to re-run: wipes every table first (see
 * resetAllTables) rather than upserting, since the historical-order generation is
 * randomized and not meaningfully upsertable. Refuses to run against a database
 * whose NODE_ENV is "production".
 */
import { PrismaClient, Prisma } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { resetAllTables } from "../lib/db/resetAllTables";
import { hashPassword } from "../lib/auth/password";
import { calcTotals, linePrice, type BillLine } from "../lib/services/billing";

const { Decimal } = Prisma;

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const SEED_PASSWORD = "demo1234";

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Matches rms-demo.jsx's daysAgo(d, h) — d days before today, at hour h local time. */
function daysAgo(d: number, h = 13): Date {
  const x = new Date();
  x.setDate(x.getDate() - d);
  x.setHours(h, 0, 0, 0);
  return x;
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run the seed script (which wipes all data) in production.");
  }

  console.log("Wiping existing data...");
  await resetAllTables(prisma);

  console.log("Seeding restaurant, floor plan, menu, inventory, staff...");
  const restaurant = await prisma.restaurant.create({
    data: {
      name: "Spice Route Kitchen",
      address: "Bandra West, Mumbai",
      gstin: "27AAACS1234A1Z5",
      taxRate: 5,
      taxInclusive: false,
      serviceChargeRate: 0,
      cashierDiscountCapPercent: 10,
      autoAcceptAggregatorOrders: true,
    },
  });

  // ---- Table sections + tables ------------------------------------------------
  const sectionDefs = [
    { key: "main", name: "Main Hall" },
    { key: "patio", name: "Patio" },
    { key: "family", name: "Family Room" },
  ];
  const sections = new Map<string, { id: string }>();
  for (const s of sectionDefs) {
    sections.set(
      s.key,
      await prisma.tableSection.create({ data: { restaurantId: restaurant.id, name: s.name } }),
    );
  }

  const tableDefs = [
    ...[1, 2, 3, 4, 5, 6].map((n) => ({
      sectionKey: "main",
      name: "T" + n,
      capacity: n % 3 === 0 ? 6 : 4,
    })),
    ...[1, 2, 3].map((n) => ({ sectionKey: "patio", name: "P" + n, capacity: 2 })),
    ...[1, 2].map((n) => ({ sectionKey: "family", name: "F" + n, capacity: 8 })),
  ];
  const tables: { id: string }[] = [];
  for (const t of tableDefs) {
    tables.push(
      await prisma.restaurantTable.create({
        data: {
          restaurantId: restaurant.id,
          sectionId: sections.get(t.sectionKey)!.id,
          name: t.name,
          capacity: t.capacity,
        },
      }),
    );
  }

  // ---- Menu categories ----------------------------------------------------
  const categoryDefs = ["Starters", "Mains", "Breads & Rice", "Drinks"];
  const categories = new Map<string, { id: string }>();
  for (const name of categoryDefs) {
    categories.set(
      name,
      await prisma.menuCategory.create({ data: { restaurantId: restaurant.id, name } }),
    );
  }

  // ---- Ingredients ----------------------------------------------------------
  // currentStock starts at 0 and is brought up via a real opening-balance
  // InventoryTransaction below — never written directly, even in seed data.
  const ingredientDefs = [
    {
      key: "paneer",
      name: "Paneer",
      unit: "g",
      opening: 4200,
      reorderThreshold: 2000,
      costPerUnit: 0.42,
    },
    {
      key: "chicken",
      name: "Chicken",
      unit: "g",
      opening: 6500,
      reorderThreshold: 3000,
      costPerUnit: 0.28,
    },
    {
      key: "rice",
      name: "Basmati rice",
      unit: "g",
      opening: 12000,
      reorderThreshold: 5000,
      costPerUnit: 0.09,
    },
    {
      key: "atta",
      name: "Atta (flour)",
      unit: "g",
      opening: 3100,
      reorderThreshold: 4000,
      costPerUnit: 0.05,
    },
    // Deliberately starts already below reorderThreshold (no buffer) so the
    // low-stock alert has a guaranteed, deterministic demo case.
    {
      key: "butter",
      name: "Butter",
      unit: "g",
      opening: 900,
      reorderThreshold: 1000,
      costPerUnit: 0.55,
    },
    {
      key: "onion",
      name: "Onion",
      unit: "g",
      opening: 8000,
      reorderThreshold: 3000,
      costPerUnit: 0.04,
    },
    {
      key: "tomato",
      name: "Tomato",
      unit: "g",
      opening: 5200,
      reorderThreshold: 3000,
      costPerUnit: 0.05,
    },
    {
      key: "cream",
      name: "Cream",
      unit: "ml",
      opening: 1400,
      reorderThreshold: 1000,
      costPerUnit: 0.3,
    },
    {
      key: "oil",
      name: "Cooking oil",
      unit: "ml",
      opening: 9000,
      reorderThreshold: 4000,
      costPerUnit: 0.14,
    },
    {
      key: "coke",
      name: "Coke (330ml)",
      unit: "pcs",
      opening: 36,
      reorderThreshold: 24,
      costPerUnit: 22,
    },
    { key: "lime", name: "Lime", unit: "pcs", opening: 40, reorderThreshold: 30, costPerUnit: 3 },
  ];
  const ingredients = new Map<string, { id: string; unit: string; reorderThreshold: number }>();
  for (const ing of ingredientDefs) {
    const row = await prisma.ingredient.create({
      data: {
        restaurantId: restaurant.id,
        name: ing.name,
        unit: ing.unit,
        currentStock: 0,
        reorderThreshold: ing.reorderThreshold,
        costPerUnit: ing.costPerUnit,
      },
    });
    ingredients.set(ing.key, {
      id: row.id,
      unit: ing.unit,
      reorderThreshold: ing.reorderThreshold,
    });
  }

  // ---- Menu items + variants + modifiers + recipes ---------------------------
  type ItemDef = {
    key: string;
    category: string;
    name: string;
    basePrice: number;
    isAvailable: boolean;
    variants: { name: string; priceDelta: number }[];
    modifiers: { name: string; priceDelta: number }[];
    recipe: { ingredient: string; quantity: number }[];
  };
  const itemDefs: ItemDef[] = [
    {
      key: "paneer_tikka",
      category: "Starters",
      name: "Paneer Tikka",
      basePrice: 260,
      isAvailable: true,
      variants: [],
      modifiers: [{ name: "Extra chutney", priceDelta: 20 }],
      recipe: [
        { ingredient: "paneer", quantity: 150 },
        { ingredient: "onion", quantity: 40 },
        { ingredient: "oil", quantity: 15 },
      ],
    },
    {
      key: "chicken_65",
      category: "Starters",
      name: "Chicken 65",
      basePrice: 290,
      isAvailable: true,
      variants: [],
      modifiers: [],
      recipe: [
        { ingredient: "chicken", quantity: 180 },
        { ingredient: "oil", quantity: 40 },
      ],
    },
    {
      key: "veg_spring_roll",
      category: "Starters",
      name: "Veg Spring Roll",
      basePrice: 180,
      isAvailable: true,
      variants: [],
      modifiers: [],
      recipe: [
        { ingredient: "onion", quantity: 30 },
        { ingredient: "oil", quantity: 30 },
      ],
    },
    {
      key: "butter_chicken",
      category: "Mains",
      name: "Butter Chicken",
      basePrice: 380,
      isAvailable: true,
      variants: [
        { name: "Half", priceDelta: 0 },
        { name: "Full", priceDelta: 180 },
      ],
      modifiers: [{ name: "Extra gravy", priceDelta: 40 }],
      recipe: [
        { ingredient: "chicken", quantity: 220 },
        { ingredient: "butter", quantity: 40 },
        { ingredient: "cream", quantity: 60 },
        { ingredient: "tomato", quantity: 120 },
        { ingredient: "onion", quantity: 60 },
      ],
    },
    {
      key: "paneer_butter_masala",
      category: "Mains",
      name: "Paneer Butter Masala",
      basePrice: 320,
      isAvailable: true,
      variants: [
        { name: "Half", priceDelta: 0 },
        { name: "Full", priceDelta: 150 },
      ],
      modifiers: [],
      recipe: [
        { ingredient: "paneer", quantity: 200 },
        { ingredient: "butter", quantity: 40 },
        { ingredient: "cream", quantity: 60 },
        { ingredient: "tomato", quantity: 120 },
        { ingredient: "onion", quantity: 60 },
      ],
    },
    {
      key: "dal_tadka",
      category: "Mains",
      name: "Dal Tadka",
      basePrice: 220,
      isAvailable: true,
      variants: [],
      modifiers: [{ name: "Extra tadka", priceDelta: 20 }],
      recipe: [
        { ingredient: "butter", quantity: 20 },
        { ingredient: "onion", quantity: 40 },
        { ingredient: "tomato", quantity: 60 },
      ],
    },
    {
      key: "chicken_biryani",
      category: "Mains",
      name: "Chicken Biryani",
      basePrice: 340,
      isAvailable: true,
      variants: [],
      modifiers: [{ name: "Extra raita", priceDelta: 30 }],
      recipe: [
        { ingredient: "chicken", quantity: 200 },
        { ingredient: "rice", quantity: 180 },
        { ingredient: "onion", quantity: 80 },
        { ingredient: "oil", quantity: 30 },
      ],
    },
    {
      key: "butter_naan",
      category: "Breads & Rice",
      name: "Butter Naan",
      basePrice: 60,
      isAvailable: true,
      variants: [],
      modifiers: [],
      recipe: [
        { ingredient: "atta", quantity: 90 },
        { ingredient: "butter", quantity: 10 },
      ],
    },
    {
      key: "tandoori_roti",
      category: "Breads & Rice",
      name: "Tandoori Roti",
      basePrice: 35,
      isAvailable: true,
      variants: [],
      modifiers: [],
      recipe: [{ ingredient: "atta", quantity: 70 }],
    },
    {
      key: "jeera_rice",
      category: "Breads & Rice",
      name: "Jeera Rice",
      basePrice: 160,
      isAvailable: true,
      variants: [],
      modifiers: [],
      recipe: [
        { ingredient: "rice", quantity: 200 },
        { ingredient: "oil", quantity: 10 },
      ],
    },
    {
      key: "coke",
      category: "Drinks",
      name: "Coke",
      basePrice: 60,
      isAvailable: true,
      variants: [],
      modifiers: [],
      recipe: [{ ingredient: "coke", quantity: 1 }],
    },
    {
      key: "fresh_lime_soda",
      category: "Drinks",
      name: "Fresh Lime Soda",
      basePrice: 90,
      isAvailable: true,
      variants: [
        { name: "Sweet", priceDelta: 0 },
        { name: "Salted", priceDelta: 0 },
      ],
      modifiers: [],
      recipe: [{ ingredient: "lime", quantity: 2 }],
    },
    {
      key: "masala_chaas",
      category: "Drinks",
      name: "Masala Chaas",
      basePrice: 70,
      isAvailable: false,
      variants: [],
      modifiers: [],
      recipe: [],
    },
  ];

  type SeededItem = {
    id: string;
    basePrice: number;
    isAvailable: boolean;
    variants: { id: string; name: string; priceDelta: number }[];
    recipe: { ingredientId: string; quantity: number }[];
  };
  const items = new Map<string, SeededItem>();
  const itemsByKeyForMapping = new Map<string, string>(); // key -> menuItemId, for channel mappings

  for (const def of itemDefs) {
    const menuItem = await prisma.menuItem.create({
      data: {
        restaurantId: restaurant.id,
        categoryId: categories.get(def.category)!.id,
        name: def.name,
        basePrice: def.basePrice,
        isAvailable: def.isAvailable,
      },
    });
    itemsByKeyForMapping.set(def.key, menuItem.id);

    const variants: { id: string; name: string; priceDelta: number }[] = [];
    for (const v of def.variants) {
      const variant = await prisma.menuVariant.create({
        data: { menuItemId: menuItem.id, name: v.name, priceDelta: v.priceDelta },
      });
      variants.push({ id: variant.id, name: v.name, priceDelta: v.priceDelta });
    }

    if (def.modifiers.length > 0) {
      const group = await prisma.modifierGroup.create({
        data: {
          menuItemId: menuItem.id,
          name: "Add-ons",
          minSelect: 0,
          maxSelect: def.modifiers.length,
        },
      });
      for (const m of def.modifiers) {
        await prisma.modifier.create({
          data: { modifierGroupId: group.id, name: m.name, priceDelta: m.priceDelta },
        });
      }
    }

    let recipe: { ingredientId: string; quantity: number }[] = [];
    if (def.recipe.length > 0) {
      const recipeRow = await prisma.recipe.create({ data: { menuItemId: menuItem.id } });
      for (const line of def.recipe) {
        await prisma.recipeIngredient.create({
          data: {
            recipeId: recipeRow.id,
            ingredientId: ingredients.get(line.ingredient)!.id,
            quantity: line.quantity,
          },
        });
      }
      recipe = def.recipe.map((l) => ({
        ingredientId: ingredients.get(l.ingredient)!.id,
        quantity: l.quantity,
      }));
    }

    items.set(def.key, {
      id: menuItem.id,
      basePrice: def.basePrice,
      isAvailable: def.isAvailable,
      variants,
      recipe,
    });
  }

  // ---- Suppliers --------------------------------------------------------------
  await prisma.supplier.createMany({
    data: [
      {
        restaurantId: restaurant.id,
        name: "Ghosh Dairy",
        contactName: "Amit Ghosh",
        phone: "98200 11223",
      },
      {
        restaurantId: restaurant.id,
        name: "Fresh Farm Poultry",
        contactName: "Rakesh",
        phone: "98330 44556",
      },
      {
        restaurantId: restaurant.id,
        name: "Metro Cash & Carry",
        contactName: null,
        phone: "022 4000 1111",
      },
    ],
  });

  // ---- Staff --------------------------------------------------------------
  // All 5 roles are seeded (matching the demo) even though this build only lets
  // Owner/Manager log in — Cashier/Waiter/Kitchen accounts still exist so the RBAC
  // guard and future role-enablement have real rows to work with.
  const staffDefs = [
    {
      key: "owner",
      name: "Ru (Owner)",
      email: "owner@demo.rest",
      role: "OWNER" as const,
      isActive: true,
    },
    {
      key: "manager",
      name: "Priya Nair",
      email: "priya@demo.rest",
      role: "MANAGER" as const,
      isActive: true,
    },
    {
      key: "cashier",
      name: "Sameer Shaikh",
      email: "sameer@demo.rest",
      role: "CASHIER" as const,
      isActive: true,
    },
    {
      key: "waiter",
      name: "Anil Kumar",
      email: "anil@demo.rest",
      role: "WAITER" as const,
      isActive: true,
    },
    {
      key: "kitchen",
      name: "Chef Bhaskar",
      email: "bhaskar@demo.rest",
      role: "KITCHEN" as const,
      isActive: true,
    },
    {
      key: "waiter2",
      name: "Deepa M.",
      email: "deepa@demo.rest",
      role: "WAITER" as const,
      isActive: false,
    },
  ];
  const passwordHash = await hashPassword(SEED_PASSWORD);
  const staff = new Map<string, { id: string }>();
  for (const s of staffDefs) {
    staff.set(
      s.key,
      await prisma.user.create({
        data: {
          restaurantId: restaurant.id,
          name: s.name,
          email: s.email,
          passwordHash,
          role: s.role,
          isActive: s.isActive,
        },
      }),
    );
  }
  const owner = staff.get("owner")!;
  const manager = staff.get("manager")!;

  // ---- Expenses -------------------------------------------------------------
  await prisma.expense.createMany({
    data: [
      {
        restaurantId: restaurant.id,
        category: "Rent",
        amount: 85000,
        note: "August",
        expenseDate: daysAgo(28),
        createdById: owner.id,
      },
      {
        restaurantId: restaurant.id,
        category: "Utilities",
        amount: 12400,
        note: "Electricity",
        expenseDate: daysAgo(6),
        createdById: manager.id,
      },
      {
        restaurantId: restaurant.id,
        category: "Salaries",
        amount: 96000,
        note: "August payroll",
        expenseDate: daysAgo(2),
        createdById: owner.id,
      },
      {
        restaurantId: restaurant.id,
        category: "Misc",
        amount: 3200,
        note: "Gas cylinder",
        expenseDate: daysAgo(1),
        createdById: manager.id,
      },
    ],
  });

  // ---- Channel mappings (Zomato/Swiggy) --------------------------------------
  const mappingDefs = [
    {
      item: "butter_chicken",
      channel: "ZOMATO" as const,
      externalItemId: "ZM-10021",
      channelPrice: 420,
    },
    {
      item: "butter_chicken",
      channel: "SWIGGY" as const,
      externalItemId: "SW-77801",
      channelPrice: 425,
    },
    {
      item: "chicken_biryani",
      channel: "ZOMATO" as const,
      externalItemId: "ZM-10034",
      channelPrice: 375,
    },
    {
      item: "chicken_biryani",
      channel: "SWIGGY" as const,
      externalItemId: "SW-77812",
      channelPrice: 380,
    },
    {
      item: "paneer_butter_masala",
      channel: "ZOMATO" as const,
      externalItemId: "ZM-10022",
      channelPrice: 355,
    },
    {
      item: "butter_naan",
      channel: "SWIGGY" as const,
      externalItemId: "SW-77830",
      channelPrice: 70,
    },
  ];
  for (const m of mappingDefs) {
    await prisma.channelMenuMapping.create({
      data: {
        restaurantId: restaurant.id,
        menuItemId: itemsByKeyForMapping.get(m.item)!,
        channel: m.channel,
        externalItemId: m.externalItemId,
        channelPrice: m.channelPrice,
        isActive: true,
      },
    });
  }

  // ---- Opening inventory balances (real InventoryTransaction rows) ----------
  console.log("Applying opening inventory balances...");
  for (const ing of ingredientDefs) {
    const target = ingredients.get(ing.key)!;
    const openingQty = ing.key === "butter" ? ing.opening : ing.opening * 3;
    await prisma.$transaction([
      prisma.ingredient.update({
        where: { id: target.id },
        data: { currentStock: openingQty },
      }),
      prisma.inventoryTransaction.create({
        data: {
          restaurantId: restaurant.id,
          ingredientId: target.id,
          type: "MANUAL_ADJUSTMENT",
          quantity: openingQty,
          reason: "Opening balance (seed)",
          createdById: owner.id,
          createdAt: daysAgo(14),
        },
      }),
      prisma.auditLog.create({
        data: {
          userId: owner.id,
          action: "STOCK_ADJUST",
          entityType: "Ingredient",
          entityId: target.id,
          before: { currentStock: "0" },
          after: { currentStock: String(openingQty), reason: "Opening balance (seed)" },
          createdAt: daysAgo(14),
        },
      }),
    ]);
  }

  // ---- ~13 days of completed historical orders -------------------------------
  console.log("Generating 13 days of historical orders...");
  const settings = {
    taxRate: restaurant.taxRate,
    taxInclusive: restaurant.taxInclusive,
    serviceChargeRate: restaurant.serviceChargeRate,
  };
  const availableItems = [...items.values()].filter((i) => i.isAvailable);
  const orderCreatorPool = [staff.get("waiter")!, staff.get("cashier")!, staff.get("manager")!];
  let externalOrderCounter = 1000;
  let ordersCreated = 0;

  for (let d = 13; d >= 1; d--) {
    const ordersToday = 6 + Math.floor(Math.random() * 6); // 6-11
    for (let k = 0; k < ordersToday; k++) {
      const source: "POS" | "ZOMATO" | "SWIGGY" =
        Math.random() < 0.3 ? pick(["ZOMATO", "SWIGGY"]) : "POS";
      const orderType: "DINE_IN" | "TAKEAWAY" =
        source === "POS" ? (Math.random() < 0.8 ? "DINE_IN" : "TAKEAWAY") : "TAKEAWAY";
      const tableId = orderType === "DINE_IN" ? pick(tables).id : null;
      const createdAt = daysAgo(d, 12 + Math.floor(Math.random() * 10));

      const lineCount = 1 + Math.floor(Math.random() * 3); // 1-3
      const lines: {
        menuItemId: string;
        variantId: string | null;
        quantity: number;
        unitPrice: Prisma.Decimal;
        ingredientDeltas: Map<string, Prisma.Decimal>;
      }[] = [];
      const consumption = new Map<string, Prisma.Decimal>();

      for (let j = 0; j < lineCount; j++) {
        const item = pick(availableItems);
        const variant = item.variants.length ? pick(item.variants) : null;
        const quantity = 1 + Math.floor(Math.random() * 2); // 1-2
        const unitPrice = linePrice(item.basePrice, variant?.priceDelta, []);
        lines.push({
          menuItemId: item.id,
          variantId: variant?.id ?? null,
          quantity,
          unitPrice,
          ingredientDeltas: new Map(),
        });
        for (const r of item.recipe) {
          const delta = new Decimal(r.quantity).mul(quantity);
          consumption.set(
            r.ingredientId,
            (consumption.get(r.ingredientId) ?? new Decimal(0)).add(delta),
          );
        }
      }

      const billLines: BillLine[] = lines.map((l) => ({
        unitPrice: l.unitPrice,
        quantity: l.quantity,
      }));
      const totals = calcTotals(billLines, null, settings);

      const externalOrderId =
        source === "POS" ? null : `${source.slice(0, 2)}-${(externalOrderCounter++).toString()}`;
      const paymentMethod: "CASH" | "CARD" | "UPI" | "OTHER" =
        source === "POS" ? pick(["CASH", "UPI", "CARD", "UPI"]) : "OTHER";
      // Aggregator orders originate from a customer on the platform, not a staff
      // member — there's no natural "creator" to attribute them to. Attributed to
      // the Manager as the operationally responsible account for now; revisit at
      // Milestone 9.5 when the real webhook ingestion pipeline is built.
      const createdBy = source === "POS" ? pick(orderCreatorPool) : manager;

      await prisma.$transaction(async (tx) => {
        const order = await tx.order.create({
          data: {
            restaurantId: restaurant.id,
            tableId,
            createdById: createdBy.id,
            orderType,
            source,
            externalOrderId,
            status: "COMPLETED",
            paymentStatus: "PAID",
            subtotal: totals.subtotal,
            taxAmount: totals.taxAmount,
            serviceCharge: totals.serviceCharge,
            roundOff: totals.roundOff,
            total: totals.total,
            createdAt,
            updatedAt: createdAt,
            items: {
              create: lines.map((l) => ({
                menuItemId: l.menuItemId,
                variantId: l.variantId,
                quantity: l.quantity,
                unitPrice: l.unitPrice,
                status: "SERVED",
              })),
            },
            payments: {
              create: [{ method: paymentMethod, amount: totals.total, createdAt }],
            },
          },
        });

        for (const [ingredientId, qty] of consumption) {
          const ingredient = await tx.ingredient.findUniqueOrThrow({ where: { id: ingredientId } });
          const deduction = Decimal.min(qty, ingredient.currentStock);
          if (deduction.lte(0)) continue;
          await tx.ingredient.update({
            where: { id: ingredientId },
            data: { currentStock: ingredient.currentStock.sub(deduction) },
          });
          await tx.inventoryTransaction.create({
            data: {
              restaurantId: restaurant.id,
              ingredientId,
              type: "SALE_DEDUCTION",
              quantity: deduction.neg(),
              orderId: order.id,
              createdById: owner.id,
              createdAt,
            },
          });
        }
      });
      ordersCreated++;
    }
  }

  console.log(`Seeded restaurant "${restaurant.name}" with ${ordersCreated} historical orders.`);
  console.log(
    `Demo accounts (password: "${SEED_PASSWORD}"): owner@demo.rest (Owner), priya@demo.rest (Manager).`,
  );
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
