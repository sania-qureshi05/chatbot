import { prisma } from "@/lib/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import { rangeFromDays, type ReportRange } from "@/lib/services/reports";
import { getLowStockIngredients } from "@/lib/services/inventory";
import { getKitchenQueue } from "@/lib/services/kitchen";
import { ORDER_INCLUDE } from "@/lib/services/orders";
import type { OrderStatus } from "@/lib/generated/prisma/enums";

const { Decimal } = Prisma;

const ACTIVE_STATUSES: OrderStatus[] = ["NEW", "CONFIRMED", "PREPARING", "READY", "SERVED", "HELD"];
const KITCHEN_ACTIVE_STATUSES: OrderStatus[] = ["CONFIRMED", "PREPARING"];
const AGING_THRESHOLD_MS = 10 * 60 * 1000;

export type DashboardSummary = Awaited<ReturnType<typeof getDashboardSummary>>;

/** The full landing-dashboard aggregate, matching rms-demo.jsx's `Dashboard` component:
 * KPI row, a per-day sales trend, per-channel breakdown, top-selling items, low-stock +
 * aging-kitchen-order alerts, and the live-orders list. Everything here reads from the
 * real Order/RestaurantTable/Ingredient/kitchen-queue data built up through M7-M17 —
 * no stubbed values remain, per M18's Definition of Done. */
export async function getDashboardSummary(restaurantId: string, days = 7) {
  const range = rangeFromDays(days);

  const [completedInRange, tables, kitchenQueue, lowStock, liveOrders] = await Promise.all([
    prisma.order.findMany({
      where: { restaurantId, status: "COMPLETED", createdAt: { gte: range.from, lte: range.to } },
      include: { items: { include: { menuItem: true } } },
    }),
    prisma.restaurantTable.findMany({ where: { restaurantId, deletedAt: null } }),
    getKitchenQueue(restaurantId),
    getLowStockIngredients(restaurantId),
    prisma.order.findMany({
      where: { restaurantId, status: { in: ACTIVE_STATUSES } },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: "asc" },
      take: 6,
    }),
  ]);

  const revenue = completedInRange.reduce((sum, o) => sum.add(o.total), new Decimal(0));
  const avgOrderValue = completedInRange.length > 0 ? revenue.div(completedInRange.length) : new Decimal(0);

  const salesTrend = buildDailyTrend(completedInRange, days);

  const sources = ["POS", "ZOMATO", "SWIGGY"] as const;
  const bySource = sources.map((source) => {
    const matching = completedInRange.filter((o) => o.source === source);
    return {
      source,
      count: matching.length,
      amount: matching.reduce((sum, o) => sum.add(o.total), new Decimal(0)).toString(),
    };
  });

  const byMenuItem = new Map<string, { name: string; qty: number; revenue: Prisma.Decimal }>();
  for (const item of completedInRange.flatMap((o) => o.items)) {
    const entry = byMenuItem.get(item.menuItemId) ?? {
      name: item.menuItem.name,
      qty: 0,
      revenue: new Decimal(0),
    };
    entry.qty += item.quantity;
    entry.revenue = entry.revenue.add(item.unitPrice.mul(item.quantity));
    byMenuItem.set(item.menuItemId, entry);
  }
  const topItems = [...byMenuItem.values()]
    .sort((a, b) => b.revenue.sub(a.revenue).toNumber())
    .slice(0, 6)
    .map((i) => ({ name: i.name, qty: i.qty, revenue: i.revenue.toString() }));

  const kitchenActive = kitchenQueue.filter((o) => KITCHEN_ACTIVE_STATUSES.includes(o.status));
  const agingOrders = kitchenActive
    .filter((o) => Date.now() - o.createdAt.getTime() > AGING_THRESHOLD_MS)
    .map((o) => ({ id: o.id, createdAt: o.createdAt.toISOString() }));

  const tableCounts = {
    available: tables.filter((t) => t.status === "AVAILABLE").length,
    occupied: tables.filter((t) => t.status === "OCCUPIED").length,
    billing: tables.filter((t) => t.status === "BILLING").length,
    reserved: tables.filter((t) => t.status === "RESERVED").length,
    total: tables.length,
  };

  return {
    range: { from: range.from.toISOString(), to: range.to.toISOString(), days },
    sales: {
      revenue: revenue.toString(),
      orderCount: completedInRange.length,
      avgOrderValue: avgOrderValue.toDecimalPlaces(2).toString(),
    },
    salesTrend,
    bySource,
    topItems,
    tables: tableCounts,
    kitchen: {
      activeOrders: liveOrders.length,
      inKitchen: kitchenActive.length,
    },
    lowStock: lowStock.map((i) => ({
      id: i.id,
      name: i.name,
      unit: i.unit,
      currentStock: i.currentStock.toString(),
      reorderThreshold: i.reorderThreshold.toString(),
    })),
    agingOrders,
    liveOrders,
  };
}

function buildDailyTrend(
  orders: { total: Prisma.Decimal; createdAt: Date }[],
  days: number,
): { label: string; amount: string }[] {
  const trend: { label: string; amount: string }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dayStart = new Date();
    dayStart.setDate(dayStart.getDate() - i);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);

    const amount = orders
      .filter((o) => o.createdAt >= dayStart && o.createdAt < dayEnd)
      .reduce((sum, o) => sum.add(o.total), new Decimal(0));

    trend.push({
      label: dayStart.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      amount: amount.toString(),
    });
  }
  return trend;
}

export type { ReportRange };
