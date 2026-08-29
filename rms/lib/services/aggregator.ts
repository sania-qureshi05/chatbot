import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";
import { calcTotals } from "@/lib/services/billing";
import { ORDER_INCLUDE } from "@/lib/services/orders";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { OrderSource } from "@/lib/generated/prisma/enums";

type AggregatorChannel = Extract<OrderSource, "ZOMATO" | "SWIGGY">;

const WEBHOOK_SECRET_ENV: Record<AggregatorChannel, string | undefined> = {
  ZOMATO: process.env.ZOMATO_WEBHOOK_SECRET,
  SWIGGY: process.env.SWIGGY_WEBHOOK_SECRET,
};

/** HMAC-SHA256 over the raw request body, hex-encoded, matching how a real
 * aggregator webhook is normally signed — verified against the *raw* body (not the
 * parsed JSON) since re-serializing JSON isn't guaranteed byte-identical to what was
 * signed. A misconfigured (empty) secret never validates, so an empty
 * ZOMATO_WEBHOOK_SECRET/SWIGGY_WEBHOOK_SECRET fails closed rather than open. */
export function verifyWebhookSignature(
  channel: AggregatorChannel,
  rawBody: string,
  signature: string | null,
): boolean {
  const secret = WEBHOOK_SECRET_ENV[channel];
  if (!secret || !signature) return false;

  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;
  return timingSafeEqual(expectedBuf, providedBuf);
}

export type AggregatorWebhookPayload = {
  externalOrderId: string;
  items: { externalItemId: string; quantity: number; notes?: string }[];
  notes?: string;
};

/** Ingests one aggregator order, idempotently keyed on (source, externalOrderId) —
 * a real unique constraint on Order, so a retried webhook delivery for an order we
 * already have just returns the existing order instead of erroring or duplicating
 * it. Each line's externalItemId is resolved through ChannelMenuMapping (Owner/
 * Manager-managed, M9.5's own CRUD) to a real MenuItem; an unmapped or inactive
 * item rejects the whole order rather than silently dropping a line, since a
 * partial delivery is worse than a clear failure the platform can retry after the
 * restaurant fixes its mapping. */
export async function ingestAggregatorOrder(params: {
  restaurantId: string;
  channel: AggregatorChannel;
  payload: AggregatorWebhookPayload;
}) {
  const existing = await prisma.order.findUnique({
    where: {
      source_externalOrderId: { source: params.channel, externalOrderId: params.payload.externalOrderId },
    },
    include: ORDER_INCLUDE,
  });
  if (existing) return { order: existing, deduped: true };

  if (params.payload.items.length === 0) {
    throw new ServiceError("VALIDATION_ERROR", "Order has no items.", { items: "required" });
  }

  const restaurant = await prisma.restaurant.findUniqueOrThrow({ where: { id: params.restaurantId } });

  const externalItemIds = params.payload.items.map((i) => i.externalItemId);
  const mappings = await prisma.channelMenuMapping.findMany({
    where: {
      restaurantId: params.restaurantId,
      channel: params.channel,
      externalItemId: { in: externalItemIds },
    },
    include: { menuItem: true },
  });
  const mappingByExternalId = new Map(mappings.map((m) => [m.externalItemId, m]));

  const lines = params.payload.items.map((item) => {
    const mapping = mappingByExternalId.get(item.externalItemId);
    if (!mapping) {
      throw new ServiceError(
        "VALIDATION_ERROR",
        `No channel mapping for external item ${item.externalItemId}.`,
        { externalItemId: "unmapped" },
      );
    }
    if (!mapping.isActive || !mapping.menuItem.isAvailable) {
      throw new ServiceError("CONFLICT", `${mapping.menuItem.name} is not available for ordering right now.`);
    }
    return {
      menuItemId: mapping.menuItemId,
      quantity: item.quantity,
      unitPrice: mapping.channelPrice ?? mapping.menuItem.basePrice,
      notes: item.notes,
    };
  });

  const totals = calcTotals(
    lines.map((l) => ({ unitPrice: l.unitPrice, quantity: l.quantity })),
    null,
    {
      taxRate: restaurant.taxRate,
      taxInclusive: restaurant.taxInclusive,
      serviceChargeRate: restaurant.serviceChargeRate,
    },
  );

  // An aggregator order has no staff member who placed it — attributed to a
  // Manager (or the Owner, if no Manager exists) as the operationally responsible
  // account, matching the same call prisma/seed.ts's historical aggregator orders
  // already make; revisit once a real webhook pipeline needs finer attribution.
  const attributedUser =
    (await prisma.user.findFirst({
      where: { restaurantId: params.restaurantId, role: "MANAGER", deletedAt: null, isActive: true },
      orderBy: { createdAt: "asc" },
    })) ??
    (await prisma.user.findFirstOrThrow({
      where: { restaurantId: params.restaurantId, role: "OWNER", deletedAt: null, isActive: true },
      orderBy: { createdAt: "asc" },
    }));

  const initialStatus = restaurant.autoAcceptAggregatorOrders ? "CONFIRMED" : "NEW";

  const order = await prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        restaurantId: params.restaurantId,
        createdById: attributedUser.id,
        orderType: "TAKEAWAY",
        source: params.channel,
        externalOrderId: params.payload.externalOrderId,
        externalRaw: params.payload as unknown as Prisma.InputJsonValue,
        status: initialStatus,
        notes: params.payload.notes,
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        serviceCharge: totals.serviceCharge,
        roundOff: totals.roundOff,
        total: totals.total,
        // Aggregator orders are pre-paid by the platform, not settled through this
        // build's own recordPayment flow — matches rms-demo.jsx's createOrder,
        // which marks a non-POS order PAID immediately with a synthetic payment.
        paymentStatus: "PAID",
        items: {
          create: lines.map((l) => ({
            menuItemId: l.menuItemId,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            notes: l.notes,
          })),
        },
        payments: {
          create: [{ method: "OTHER", amount: totals.total, referenceNo: params.payload.externalOrderId }],
        },
      },
    });
    return tx.order.findUniqueOrThrow({ where: { id: created.id }, include: ORDER_INCLUDE });
  });

  return { order, deduped: false };
}
