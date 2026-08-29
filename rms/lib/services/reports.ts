import { prisma } from "@/lib/prisma";
import { Prisma } from "@/lib/generated/prisma/client";

const { Decimal } = Prisma;

export type ReportRange = { from: Date; to: Date };

/** Matches rms-demo.jsx's day-range selector (Today/7/14/30 days) — `days` counts the
 * current day as day 1, so `days: 7` means "the last 7 calendar days including today". */
export function rangeFromDays(days: number): ReportRange {
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - (days - 1));
  from.setHours(0, 0, 0, 0);
  return { from, to };
}

const COMPLETED_ORDER_INCLUDE = {
  items: { include: { menuItem: true } },
  payments: true,
} satisfies Prisma.OrderInclude;

async function completedOrdersInRange(restaurantId: string, range: ReportRange) {
  return prisma.order.findMany({
    where: {
      restaurantId,
      status: "COMPLETED",
      createdAt: { gte: range.from, lte: range.to },
    },
    include: COMPLETED_ORDER_INCLUDE,
  });
}

export async function getSalesReport(restaurantId: string, range: ReportRange) {
  const orders = await completedOrdersInRange(restaurantId, range);

  const revenue = orders.reduce((sum, o) => sum.add(o.total), new Decimal(0));
  const taxCollected = orders.reduce((sum, o) => sum.add(o.taxAmount), new Decimal(0));
  const discountTotal = orders.reduce((sum, o) => {
    if (!o.discountType || !o.discountValue) return sum;
    const amount =
      o.discountType === "PERCENTAGE" ? o.subtotal.mul(o.discountValue).div(100) : o.discountValue;
    return sum.add(Decimal.min(amount, o.subtotal));
  }, new Decimal(0));
  const avgOrderValue = orders.length > 0 ? revenue.div(orders.length) : new Decimal(0);

  const methods = ["CASH", "CARD", "UPI", "OTHER"] as const;
  const byPaymentMethod = methods.map((method) => ({
    method,
    amount: orders
      .flatMap((o) => o.payments)
      .filter((p) => p.method === method && p.amount.greaterThan(0))
      .reduce((sum, p) => sum.add(p.amount), new Decimal(0))
      .toString(),
  }));

  const orderTypes = [
    { orderType: "DINE_IN" as const, label: "Dine in" },
    { orderType: "TAKEAWAY" as const, label: "Takeaway" },
  ];
  const byOrderType = orderTypes.map(({ orderType, label }) => {
    const matching = orders.filter((o) => o.orderType === orderType && o.source === "POS");
    return {
      label,
      count: matching.length,
      amount: matching.reduce((sum, o) => sum.add(o.total), new Decimal(0)).toString(),
    };
  });

  const sources = ["POS", "ZOMATO", "SWIGGY"] as const;
  const byChannel = sources.map((source) => {
    const matching = orders.filter((o) => o.source === source);
    return {
      source,
      count: matching.length,
      amount: matching.reduce((sum, o) => sum.add(o.total), new Decimal(0)).toString(),
    };
  });

  return {
    orderCount: orders.length,
    revenue: revenue.toString(),
    taxCollected: taxCollected.toString(),
    discountTotal: discountTotal.toString(),
    avgOrderValue: avgOrderValue.toDecimalPlaces(2).toString(),
    byPaymentMethod,
    byOrderType,
    byChannel,
  };
}

export async function getMenuPerformanceReport(restaurantId: string, range: ReportRange) {
  const orders = await completedOrdersInRange(restaurantId, range);
  const items = orders.flatMap((o) => o.items);

  const byMenuItem = new Map<string, { name: string; qty: number; revenue: Prisma.Decimal }>();
  for (const item of items) {
    const entry = byMenuItem.get(item.menuItemId) ?? {
      name: item.menuItem.name,
      qty: 0,
      revenue: new Decimal(0),
    };
    entry.qty += item.quantity;
    entry.revenue = entry.revenue.add(item.unitPrice.mul(item.quantity));
    byMenuItem.set(item.menuItemId, entry);
  }

  const rows = [...byMenuItem.values()].sort((a, b) => b.revenue.sub(a.revenue).toNumber());
  const totalRevenue = rows.reduce((sum, r) => sum.add(r.revenue), new Decimal(0));

  return rows.map((r) => ({
    name: r.name,
    qty: r.qty,
    revenue: r.revenue.toString(),
    sharePercent: totalRevenue.greaterThan(0)
      ? r.revenue.div(totalRevenue).mul(100).toDecimalPlaces(1).toString()
      : "0",
  }));
}

export async function getInventoryReport(restaurantId: string, range: ReportRange) {
  const [ingredients, transactions] = await Promise.all([
    prisma.ingredient.findMany({ where: { restaurantId, deletedAt: null }, orderBy: { name: "asc" } }),
    prisma.inventoryTransaction.findMany({
      where: { restaurantId, createdAt: { gte: range.from, lte: range.to } },
    }),
  ]);

  const sumAbsByType = (ingredientId: string, type: string) =>
    transactions
      .filter((t) => t.ingredientId === ingredientId && t.type === type)
      .reduce((sum, t) => sum.add(t.quantity.abs()), new Decimal(0));

  return ingredients.map((i) => ({
    id: i.id,
    name: i.name,
    unit: i.unit,
    currentStock: i.currentStock.toString(),
    consumed: sumAbsByType(i.id, "SALE_DEDUCTION").toString(),
    wastage: sumAbsByType(i.id, "WASTAGE").toString(),
    purchased: sumAbsByType(i.id, "PURCHASE_IN").toString(),
    value: i.currentStock.mul(i.costPerUnit).toString(),
  }));
}

/** Food cost is computed from the SALE_DEDUCTION transactions actually recorded in
 * this range (real deducted quantities, already capped at available stock by
 * deductStockForOrder) times each ingredient's *current* cost — more accurate than
 * rms-demo.jsx's approach of recomputing recipe-qty × item-qty from scratch, since a
 * transaction-based sum reflects what was truly deducted even when a shortage capped
 * it. Historical cost isn't snapshotted per transaction (matching the demo, which
 * also only ever reads the ingredient's current costPerUnit), so a cost change after
 * the fact does shift past P&L reports — a known, accepted simplification. */
export async function getExpensePnlReport(restaurantId: string, range: ReportRange) {
  const [orders, expenses, ingredients, saleDeductions] = await Promise.all([
    completedOrdersInRange(restaurantId, range),
    prisma.expense.findMany({
      where: { restaurantId, expenseDate: { gte: range.from, lte: range.to } },
      orderBy: { expenseDate: "desc" },
    }),
    prisma.ingredient.findMany({ where: { restaurantId, deletedAt: null } }),
    prisma.inventoryTransaction.findMany({
      where: {
        restaurantId,
        type: "SALE_DEDUCTION",
        createdAt: { gte: range.from, lte: range.to },
      },
    }),
  ]);

  const costByIngredient = new Map(ingredients.map((i) => [i.id, i.costPerUnit]));
  const foodCost = saleDeductions.reduce((sum, t) => {
    const cost = costByIngredient.get(t.ingredientId) ?? new Decimal(0);
    return sum.add(t.quantity.abs().mul(cost));
  }, new Decimal(0));

  const revenue = orders.reduce((sum, o) => sum.add(o.total), new Decimal(0));
  const expenseTotal = expenses.reduce((sum, e) => sum.add(e.amount), new Decimal(0));
  const grossProfit = revenue.sub(foodCost).sub(expenseTotal);

  return {
    revenue: revenue.toString(),
    foodCost: foodCost.toString(),
    foodCostPercent: revenue.greaterThan(0)
      ? foodCost.div(revenue).mul(100).toDecimalPlaces(1).toString()
      : "0",
    expenseTotal: expenseTotal.toString(),
    grossProfit: grossProfit.toString(),
    expenses: expenses.map((e) => ({
      id: e.id,
      category: e.category,
      amount: e.amount.toString(),
      note: e.note,
      expenseDate: e.expenseDate,
    })),
  };
}
