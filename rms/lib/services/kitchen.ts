import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";
import { ORDER_INCLUDE } from "@/lib/services/orders";
import { syncOrderStatusToChannel } from "@/lib/services/channelSync";
import type { OrderStatus } from "@/lib/generated/prisma/enums";

/** Orders visible on Kitchen Display — sent to the kitchen but not yet fully served,
 * matching 08-page-specifications.md's three columns (New/Preparing/Ready). SERVED
 * itself is a front-of-house action (Order Detail's "Mark served"), not a kitchen
 * column, so it's deliberately excluded from the queue. */
const KITCHEN_QUEUE_STATUSES: OrderStatus[] = ["CONFIRMED", "PREPARING", "READY"];

/** OrderItem.status only ever moves NEW -> PREPARING -> READY from the kitchen side
 * (per OrderItem.status's schema comment, "per-item kitchen status subset"); SERVED is
 * reachable only via serveOrder's bulk update once the whole order is marked served. */
const ITEM_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  NEW: ["PREPARING"],
  CONFIRMED: [],
  PREPARING: ["READY"],
  READY: [],
  SERVED: [],
  COMPLETED: [],
  CANCELLED: [],
  HELD: [],
};

export function isValidItemTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ITEM_TRANSITIONS[from]?.includes(to) ?? false;
}

export function getKitchenQueue(restaurantId: string) {
  return prisma.order.findMany({
    where: { restaurantId, status: { in: KITCHEN_QUEUE_STATUSES } },
    include: ORDER_INCLUDE,
    orderBy: { createdAt: "asc" },
  });
}

/** Advances one item's status and derives the order's aggregate status from every
 * sibling item — the roadmap's "order-ready aggregation logic" — inside the same
 * transaction, so the two never observably disagree. An order still in CONFIRMED
 * moves to PREPARING the moment any item leaves NEW; it moves to READY only once
 * every item has reached READY (or, in principle, SERVED, though that never happens
 * here since serveOrder bulk-transitions after READY, not before). */
export async function advanceOrderItemStatus(params: {
  restaurantId: string;
  orderItemId: string;
  toStatus: OrderStatus;
}) {
  const item = await prisma.orderItem.findFirst({
    where: { id: params.orderItemId, order: { restaurantId: params.restaurantId } },
    include: { order: true },
  });
  if (!item) throw new ServiceError("NOT_FOUND", "Order item not found.");
  if (!KITCHEN_QUEUE_STATUSES.includes(item.order.status)) {
    throw new ServiceError("CONFLICT", "This order is not in the kitchen queue.");
  }
  if (!isValidItemTransition(item.status, params.toStatus)) {
    throw new ServiceError("CONFLICT", `Invalid item transition ${item.status} → ${params.toStatus}.`);
  }

  return prisma.$transaction(async (tx) => {
    await tx.orderItem.update({ where: { id: item.id }, data: { status: params.toStatus } });

    const siblings = await tx.orderItem.findMany({ where: { orderId: item.orderId } });
    const statuses = siblings.map((s) => (s.id === item.id ? params.toStatus : s.status));

    let nextOrderStatus: OrderStatus | null = null;
    if (statuses.every((s) => s === "READY" || s === "SERVED")) {
      nextOrderStatus = "READY";
    } else if (statuses.some((s) => s !== "NEW")) {
      nextOrderStatus = "PREPARING";
    }

    if (nextOrderStatus && nextOrderStatus !== item.order.status) {
      await tx.order.update({ where: { id: item.orderId }, data: { status: nextOrderStatus } });
      // Matches rms-demo.jsx's own sync trigger exactly: PREPARING and READY are the
      // two order-status changes that get pushed back to the platform, not every
      // transition (e.g. not the initial accept into CONFIRMED).
      if (nextOrderStatus === "PREPARING" || nextOrderStatus === "READY") {
        syncOrderStatusToChannel({
          source: item.order.source,
          externalOrderId: item.order.externalOrderId,
          status: nextOrderStatus,
        });
      }
    }

    return tx.order.findUniqueOrThrow({ where: { id: item.orderId }, include: ORDER_INCLUDE });
  });
}
