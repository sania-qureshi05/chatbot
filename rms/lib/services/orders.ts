import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";
import { writeAuditLog } from "@/lib/services/auditLog";
import { calcTotals, linePrice, type BillLine } from "@/lib/services/billing";
import { isValidTableTransition } from "@/lib/services/tables";
import { Prisma } from "@/lib/generated/prisma/client";
import type {
  DiscountType,
  OrderSource,
  OrderStatus,
  OrderType,
  PaymentMethod,
} from "@/lib/generated/prisma/enums";

const { Decimal } = Prisma;

const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  "NEW",
  "CONFIRMED",
  "PREPARING",
  "READY",
  "SERVED",
  "HELD",
];

/** Order state machine per rms-demo.jsx's `transition` map, extended with NEW as the
 * pre-kitchen draft state this build's POS creates before Send to Kitchen (the demo
 * skips straight to CONFIRMED on creation; the roadmap's separate
 * POST /api/orders/:id/send-to-kitchen endpoint needs a state to transition *from*). */
const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  NEW: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PREPARING", "CANCELLED", "HELD"],
  PREPARING: ["READY", "CANCELLED"],
  READY: ["SERVED", "COMPLETED"],
  SERVED: ["COMPLETED", "CANCELLED"],
  HELD: ["CONFIRMED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

/** Pure and exhaustively unit-testable, independent of any DB-touching business rule
 * (e.g. "COMPLETED requires a fully paid bill" belongs in the service layer, M10/M11). */
export function isValidOrderTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export const ORDER_INCLUDE = {
  table: true,
  items: {
    include: {
      menuItem: true,
      variant: true,
      modifiers: { include: { modifier: true } },
    },
  },
  payments: true,
} satisfies Prisma.OrderInclude;

export type OrderItemInput = {
  menuItemId: string;
  variantId?: string;
  modifierIds: string[];
  quantity: number;
  notes?: string;
};

type ResolvedLine = {
  menuItemId: string;
  variantId?: string;
  modifiers: { modifierId: string; priceDelta: Prisma.Decimal }[];
  quantity: number;
  notes?: string;
  unitPrice: Prisma.Decimal;
};

/** Validates every line against the live menu (item exists, is available, variant/
 * modifiers actually belong to it) and snapshots the priced unit cost — the same
 * snapshot-at-order-time rule OrderItem.unitPrice's schema comment documents, so a
 * later menu price change never reprices an order already in flight. */
async function resolveOrderLines(
  restaurantId: string,
  items: OrderItemInput[],
): Promise<ResolvedLine[]> {
  const menuItemIds = [...new Set(items.map((i) => i.menuItemId))];
  const menuItems = await prisma.menuItem.findMany({
    where: { id: { in: menuItemIds }, restaurantId, deletedAt: null },
    include: { variants: true, modifierGroups: { include: { modifiers: true } } },
  });
  const byId = new Map(menuItems.map((m) => [m.id, m]));

  return items.map((line) => {
    const menuItem = byId.get(line.menuItemId);
    if (!menuItem) {
      throw new ServiceError("VALIDATION_ERROR", "Menu item not found.", {
        menuItemId: "invalid",
      });
    }
    if (!menuItem.isAvailable) {
      throw new ServiceError("CONFLICT", `${menuItem.name} is currently unavailable.`);
    }

    let variant = null;
    if (line.variantId) {
      variant = menuItem.variants.find((v) => v.id === line.variantId && !v.deletedAt) ?? null;
      if (!variant) {
        throw new ServiceError("VALIDATION_ERROR", "Variant not found.", { variantId: "invalid" });
      }
    }

    const availableModifiers = menuItem.modifierGroups.flatMap((g) => g.modifiers);
    const modifiers = line.modifierIds.map((id) => {
      const modifier = availableModifiers.find((m) => m.id === id);
      if (!modifier) {
        throw new ServiceError("VALIDATION_ERROR", "Modifier not found.", { modifierIds: "invalid" });
      }
      return modifier;
    });

    const unitPrice = linePrice(
      menuItem.basePrice,
      variant?.priceDelta,
      modifiers.map((m) => m.priceDelta),
    );

    return {
      menuItemId: menuItem.id,
      variantId: variant?.id,
      modifiers: modifiers.map((m) => ({ modifierId: m.id, priceDelta: m.priceDelta })),
      quantity: line.quantity,
      notes: line.notes,
      unitPrice,
    };
  });
}

async function recalcOrderTotals(tx: Prisma.TransactionClient, orderId: string, restaurantId: string) {
  const [order, restaurant] = await Promise.all([
    tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } }),
    tx.restaurant.findUniqueOrThrow({ where: { id: restaurantId } }),
  ]);

  const lines: BillLine[] = order.items.map((i) => ({ unitPrice: i.unitPrice, quantity: i.quantity }));
  const discount = order.discountType
    ? { type: order.discountType, value: order.discountValue! }
    : null;
  const totals = calcTotals(lines, discount, {
    taxRate: restaurant.taxRate,
    taxInclusive: restaurant.taxInclusive,
    serviceChargeRate: restaurant.serviceChargeRate,
  });

  return tx.order.update({
    where: { id: orderId },
    data: {
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      serviceCharge: totals.serviceCharge,
      roundOff: totals.roundOff,
      total: totals.total,
    },
    include: ORDER_INCLUDE,
  });
}

export async function createOrder(params: {
  restaurantId: string;
  actingUserId: string;
  orderType: OrderType;
  tableId?: string;
  items: OrderItemInput[];
  notes?: string;
}) {
  let table = null;
  if (params.orderType === "DINE_IN") {
    table = await prisma.restaurantTable.findFirst({
      where: { id: params.tableId, restaurantId: params.restaurantId, deletedAt: null },
    });
    if (!table) {
      throw new ServiceError("VALIDATION_ERROR", "Table not found.", { tableId: "invalid" });
    }
    if (table.status !== "AVAILABLE" && table.status !== "RESERVED") {
      throw new ServiceError("CONFLICT", "This table already has an active order.");
    }
  }

  const lines = await resolveOrderLines(params.restaurantId, params.items);

  return prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        restaurantId: params.restaurantId,
        tableId: table?.id,
        createdById: params.actingUserId,
        orderType: params.orderType,
        notes: params.notes,
        items: {
          create: lines.map((line) => ({
            menuItemId: line.menuItemId,
            variantId: line.variantId,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            notes: line.notes,
            modifiers: { create: line.modifiers },
          })),
        },
      },
    });

    if (table) {
      await tx.restaurantTable.update({ where: { id: table.id }, data: { status: "OCCUPIED" } });
    }

    return recalcOrderTotals(tx, created.id, params.restaurantId);
  });
}

export async function getOrder(restaurantId: string, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, restaurantId },
    include: ORDER_INCLUDE,
  });
  if (!order) throw new ServiceError("NOT_FOUND", "Order not found.");
  return order;
}

export async function updateOrderItems(restaurantId: string, orderId: string, items: OrderItemInput[]) {
  const order = await prisma.order.findFirst({ where: { id: orderId, restaurantId } });
  if (!order) throw new ServiceError("NOT_FOUND", "Order not found.");
  if (order.status !== "NEW") {
    throw new ServiceError(
      "CONFLICT",
      "Items can only be edited before the order is sent to the kitchen.",
    );
  }

  const lines = await resolveOrderLines(restaurantId, items);

  return prisma.$transaction(async (tx) => {
    await tx.orderItemModifier.deleteMany({ where: { orderItem: { orderId } } });
    await tx.orderItem.deleteMany({ where: { orderId } });

    for (const line of lines) {
      await tx.orderItem.create({
        data: {
          orderId,
          menuItemId: line.menuItemId,
          variantId: line.variantId,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          notes: line.notes,
          modifiers: { create: line.modifiers },
        },
      });
    }

    return recalcOrderTotals(tx, orderId, restaurantId);
  });
}

export async function applyDiscount(params: {
  restaurantId: string;
  orderId: string;
  actingUserId: string;
  discountType: DiscountType | null;
  discountValue: number | null;
  reason?: string;
}) {
  const order = await prisma.order.findFirst({
    where: { id: params.orderId, restaurantId: params.restaurantId },
  });
  if (!order) throw new ServiceError("NOT_FOUND", "Order not found.");
  if (order.status === "CANCELLED" || order.status === "COMPLETED") {
    throw new ServiceError("CONFLICT", "Discount can only be applied before the order is completed.");
  }
  if (order.paymentStatus === "PAID" || order.paymentStatus === "REFUNDED") {
    throw new ServiceError("CONFLICT", "Discount can only be applied before the bill is paid.");
  }

  const restaurant = await prisma.restaurant.findUniqueOrThrow({
    where: { id: params.restaurantId },
  });
  const capPercent = Number(restaurant.cashierDiscountCapPercent);
  const overCap =
    params.discountType === "PERCENTAGE" &&
    params.discountValue !== null &&
    params.discountValue > capPercent;

  if (overCap && (!params.reason || params.reason.trim().length < 3)) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      `Discounts above ${capPercent}% require a reason (min 3 characters).`,
      { reason: "required" },
    );
  }

  return prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: order.id },
      data: { discountType: params.discountType, discountValue: params.discountValue },
    });

    if (overCap) {
      await writeAuditLog(tx, {
        userId: params.actingUserId,
        action: "DISCOUNT_OVERRIDE",
        entityType: "Order",
        entityId: order.id,
        before: {
          discountType: order.discountType,
          discountValue: order.discountValue?.toString() ?? null,
        },
        after: {
          discountType: params.discountType,
          discountValue: params.discountValue,
          reason: params.reason,
        },
      });
    }

    return recalcOrderTotals(tx, order.id, params.restaurantId);
  });
}

export async function sendToKitchen(restaurantId: string, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, restaurantId },
    include: { items: true },
  });
  if (!order) throw new ServiceError("NOT_FOUND", "Order not found.");
  if (order.items.length === 0) {
    throw new ServiceError("CONFLICT", "Cannot send an empty order to the kitchen.");
  }
  if (!isValidOrderTransition(order.status, "CONFIRMED")) {
    throw new ServiceError("CONFLICT", `Invalid transition ${order.status} → CONFIRMED.`);
  }

  return prisma.order.update({
    where: { id: order.id },
    data: { status: "CONFIRMED" },
    include: ORDER_INCLUDE,
  });
}

/** READY -> SERVED, the one order-level transition Kitchen Display doesn't drive
 * (it's a front-of-house action once food leaves the pass, per Order Detail's "Mark
 * served" button) — bulk-transitions every OrderItem to SERVED too, matching
 * rms-demo.jsx's `transition` function which sets every line's status alongside the
 * order's when the target is SERVED. Not a sensitive write per the kickoff's list, so
 * no reason/audit log, same as resumeOrder.
 *
 * Also auto-triggers billing: a served dine-in order's table moves straight to
 * BILLING in the same transaction, so staff no longer need a separate manual
 * "Request bill" click for the normal flow — Order Detail just navigates to the bill
 * screen once this resolves. Only auto-transitions when OCCUPIED -> BILLING is
 * already a valid move (isValidTableTransition, the same single source of truth
 * changeTableStatus itself uses); if the table is somehow already elsewhere (e.g. an
 * operator manually moved it), served silently skips the table change rather than
 * erroring — serving the order should never fail because of table state. */
export async function serveOrder(restaurantId: string, orderId: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, restaurantId } });
  if (!order) throw new ServiceError("NOT_FOUND", "Order not found.");
  if (order.status !== "READY") {
    throw new ServiceError("CONFLICT", `Invalid transition ${order.status} → SERVED.`);
  }

  return prisma.$transaction(async (tx) => {
    await tx.orderItem.updateMany({ where: { orderId }, data: { status: "SERVED" } });
    const updated = await tx.order.update({ where: { id: orderId }, data: { status: "SERVED" } });

    if (updated.orderType === "DINE_IN" && updated.tableId) {
      const table = await tx.restaurantTable.findUnique({ where: { id: updated.tableId } });
      if (table && isValidTableTransition(table.status, "BILLING")) {
        await tx.restaurantTable.update({ where: { id: table.id }, data: { status: "BILLING" } });
      }
    }

    // Re-fetched with the include so the returned `table` reflects the Billing move
    // above, not the pre-transition snapshot.
    return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: ORDER_INCLUDE });
  });
}

export type OrderListFilters = {
  status?: OrderStatus | "ACTIVE";
  orderType?: OrderType;
  source?: OrderSource;
  paymentMethod?: PaymentMethod | "UNPAID";
  dateFrom?: Date;
  dateTo?: Date;
};

/** The kickoff's payment-mode-per-order requirement, beyond what rms-demo.jsx's Orders
 * page itself renders: per-mode totals are summed over the currently filtered order set
 * (in memory, not a second DB query) exactly like the demo's own bottom summary bar sums
 * `shown`, not the whole table — so the totals always match what's on screen. */
export async function listOrders(restaurantId: string, filters: OrderListFilters = {}) {
  const where: Prisma.OrderWhereInput = {
    restaurantId,
    ...(filters.status === "ACTIVE"
      ? { status: { in: ACTIVE_ORDER_STATUSES } }
      : filters.status
        ? { status: filters.status }
        : {}),
    ...(filters.orderType ? { orderType: filters.orderType } : {}),
    ...(filters.source ? { source: filters.source } : {}),
    ...(filters.dateFrom || filters.dateTo
      ? {
          createdAt: {
            ...(filters.dateFrom ? { gte: filters.dateFrom } : {}),
            ...(filters.dateTo ? { lte: filters.dateTo } : {}),
          },
        }
      : {}),
  };

  if (filters.paymentMethod === "UNPAID") {
    where.payments = { none: { amount: { gt: 0 } } };
  } else if (filters.paymentMethod) {
    where.payments = { some: { method: filters.paymentMethod, amount: { gt: 0 } } };
  }

  const orders = await prisma.order.findMany({
    where,
    include: ORDER_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const totalsByMethod = new Map<PaymentMethod, { amount: Prisma.Decimal; count: number }>();
  for (const order of orders) {
    for (const payment of order.payments) {
      if (payment.amount.lte(0)) continue;
      const entry = totalsByMethod.get(payment.method) ?? { amount: new Decimal(0), count: 0 };
      entry.amount = entry.amount.add(payment.amount);
      entry.count += 1;
      totalsByMethod.set(payment.method, entry);
    }
  }

  return {
    orders,
    paymentModeTotals: [...totalsByMethod.entries()].map(([method, v]) => ({
      method,
      amount: v.amount.toString(),
      count: v.count,
    })),
  };
}

/** Every valid target of `CANCELLED` (see ORDER_TRANSITIONS) is reachable from here —
 * notably NOT `READY`, matching rms-demo.jsx's own `transition` allowed-map even though
 * its OrderDetail UI shows a Cancel button for READY orders too (a UI/logic mismatch in
 * the demo; this build's Order Detail page only renders Cancel when the transition is
 * actually valid, so the affordance and the rule agree). */
export async function cancelOrder(params: {
  restaurantId: string;
  orderId: string;
  actingUserId: string;
  reason: string;
}) {
  const order = await prisma.order.findFirst({
    where: { id: params.orderId, restaurantId: params.restaurantId },
  });
  if (!order) throw new ServiceError("NOT_FOUND", "Order not found.");
  if (!isValidOrderTransition(order.status, "CANCELLED")) {
    throw new ServiceError("CONFLICT", `Invalid transition ${order.status} → CANCELLED.`);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.order.update({
      where: { id: order.id },
      data: { status: "CANCELLED" },
      include: ORDER_INCLUDE,
    });
    if (order.tableId) {
      await tx.restaurantTable.update({ where: { id: order.tableId }, data: { status: "AVAILABLE" } });
    }
    await writeAuditLog(tx, {
      userId: params.actingUserId,
      action: "ORDER_CANCEL",
      entityType: "Order",
      entityId: order.id,
      before: { status: order.status },
      after: { status: "CANCELLED", reason: params.reason },
    });
    return updated;
  });
}

/** Only CONFIRMED -> HELD per the transition graph — a HELD order pauses the kitchen
 * queue without releasing its table (unlike cancelling). */
export async function holdOrder(params: {
  restaurantId: string;
  orderId: string;
  actingUserId: string;
  reason: string;
}) {
  const order = await prisma.order.findFirst({
    where: { id: params.orderId, restaurantId: params.restaurantId },
  });
  if (!order) throw new ServiceError("NOT_FOUND", "Order not found.");
  if (!isValidOrderTransition(order.status, "HELD")) {
    throw new ServiceError("CONFLICT", `Invalid transition ${order.status} → HELD.`);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.order.update({
      where: { id: order.id },
      data: { status: "HELD" },
      include: ORDER_INCLUDE,
    });
    await writeAuditLog(tx, {
      userId: params.actingUserId,
      action: "ORDER_HOLD",
      entityType: "Order",
      entityId: order.id,
      before: { status: order.status },
      after: { status: "HELD", reason: params.reason },
    });
    return updated;
  });
}

/** Resuming isn't itself a sensitive write (only entering HELD is, per holdOrder's audit
 * entry) so no reason/audit log here — deliberately checks status === "HELD" directly
 * rather than reusing isValidOrderTransition(status, "CONFIRMED"), since that same target
 * is also valid from NEW (sendToKitchen's edge) and this endpoint is only the resume path. */
export async function resumeOrder(restaurantId: string, orderId: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, restaurantId } });
  if (!order) throw new ServiceError("NOT_FOUND", "Order not found.");
  if (order.status !== "HELD") {
    throw new ServiceError("CONFLICT", `Invalid transition ${order.status} → CONFIRMED.`);
  }

  return prisma.order.update({
    where: { id: order.id },
    data: { status: "CONFIRMED" },
    include: ORDER_INCLUDE,
  });
}
