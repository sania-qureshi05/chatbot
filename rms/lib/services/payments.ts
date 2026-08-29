import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";
import { writeAuditLog } from "@/lib/services/auditLog";
import { ORDER_INCLUDE, isValidOrderTransition } from "@/lib/services/orders";
import { deductStockForOrder } from "@/lib/services/inventory";
import { Prisma } from "@/lib/generated/prisma/client";
import type { PaymentMethod } from "@/lib/generated/prisma/enums";

const { Decimal } = Prisma;

/** Rounding-safe "fully paid" threshold, matching rms-demo.jsx's own epsilon
 * (0.001 there, on plain floats) adapted to Decimal money — Order.total can carry a
 * fractional round-off, so an exact equality check would false-negative. */
const PAID_EPSILON = new Decimal("0.01");

/** Records one payment against an order, matching rms-demo.jsx's recordPayment rules:
 * amount must be positive, and paid-so-far (every payment's amount, refunds included,
 * since a refund is stored as a negative Payment) plus this one can't exceed the bill
 * total. Reaching PAID auto-completes the order and frees its table when doing so is a
 * valid transition (i.e. the kitchen has already finished — READY or SERVED); if not,
 * the payment still records and the order stays wherever it is, since a bill can
 * legitimately be settled at a different moment than the food is finished. Reaching
 * COMPLETED also deducts recipe-linked stock (lib/services/inventory.ts's
 * deductStockForOrder, from Milestone 12), inside the same transaction as the
 * completion write. */
export async function recordPayment(params: {
  restaurantId: string;
  orderId: string;
  actingUserId: string;
  method: PaymentMethod;
  amount: number;
  referenceNo?: string;
}) {
  const order = await prisma.order.findFirst({
    where: { id: params.orderId, restaurantId: params.restaurantId },
    include: { payments: true },
  });
  if (!order) throw new ServiceError("NOT_FOUND", "Order not found.");
  if (order.status === "CANCELLED") {
    throw new ServiceError("CONFLICT", "Cannot record a payment on a cancelled order.");
  }
  if (order.paymentStatus === "PAID" || order.paymentStatus === "REFUNDED") {
    throw new ServiceError("CONFLICT", "This bill is already settled.");
  }

  const amount = new Decimal(params.amount);
  const paidSoFar = order.payments.reduce((sum, p) => sum.add(p.amount), new Decimal(0));
  if (paidSoFar.add(amount).greaterThan(order.total.add(PAID_EPSILON))) {
    throw new ServiceError("CONFLICT", "Overpayment rejected — exceeds the bill total.");
  }

  const totalPaid = paidSoFar.add(amount);
  const isFullyPaid = totalPaid.greaterThanOrEqualTo(order.total.sub(PAID_EPSILON));
  const nextPaymentStatus = isFullyPaid ? "PAID" : "PARTIALLY_PAID";
  const canComplete = isFullyPaid && isValidOrderTransition(order.status, "COMPLETED");

  return prisma.$transaction(async (tx) => {
    await tx.payment.create({
      data: {
        orderId: order.id,
        method: params.method,
        amount,
        referenceNo: params.referenceNo,
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: nextPaymentStatus,
        status: canComplete ? "COMPLETED" : undefined,
      },
    });

    if (canComplete) {
      await deductStockForOrder(tx, {
        restaurantId: params.restaurantId,
        orderId: order.id,
        actingUserId: params.actingUserId,
      });
    }

    if (canComplete && order.tableId) {
      await tx.restaurantTable.update({ where: { id: order.tableId }, data: { status: "AVAILABLE" } });
    } else if (!isFullyPaid && order.tableId) {
      // Still owed money — make sure the table reads Billing even if payment was
      // recorded without going through the "Request bill" step first.
      const table = await tx.restaurantTable.findUnique({ where: { id: order.tableId } });
      if (table && table.status === "OCCUPIED") {
        await tx.restaurantTable.update({ where: { id: order.tableId }, data: { status: "BILLING" } });
      }
    }

    return tx.order.findUniqueOrThrow({ where: { id: order.id }, include: ORDER_INCLUDE });
  });
}

/** Refund is one of the kickoff's explicit sensitive writes — audit-logged inside the
 * same transaction. Matches rms-demo.jsx: only a fully PAID order can be refunded,
 * stored as a negative Payment row (status REFUNDED) rather than deleting/mutating the
 * original payments, and the order's paymentStatus moves to REFUNDED unconditionally
 * (the demo doesn't distinguish a partial refund's payment-status from a full one, and
 * neither schema nor docs specify a finer state — kept the demo's simpler rule rather
 * than inventing one). Order.status is left untouched, same as the demo. */
export async function refundOrder(params: {
  restaurantId: string;
  orderId: string;
  actingUserId: string;
  method: PaymentMethod;
  amount: number;
  reason: string;
}) {
  const order = await prisma.order.findFirst({
    where: { id: params.orderId, restaurantId: params.restaurantId },
    include: { payments: true },
  });
  if (!order) throw new ServiceError("NOT_FOUND", "Order not found.");
  if (order.paymentStatus !== "PAID") {
    throw new ServiceError("CONFLICT", "Only a fully paid order can be refunded.");
  }

  const amount = new Decimal(params.amount);
  const paidSoFar = order.payments.reduce((sum, p) => sum.add(p.amount), new Decimal(0));
  if (amount.greaterThan(paidSoFar.add(PAID_EPSILON))) {
    throw new ServiceError("CONFLICT", "Refund amount exceeds what was paid.");
  }

  return prisma.$transaction(async (tx) => {
    await tx.payment.create({
      data: {
        orderId: order.id,
        method: params.method,
        amount: amount.negated(),
        status: "REFUNDED",
      },
    });

    const updated = await tx.order.update({
      where: { id: order.id },
      data: { paymentStatus: "REFUNDED" },
      include: ORDER_INCLUDE,
    });

    await writeAuditLog(tx, {
      userId: params.actingUserId,
      action: "REFUND",
      entityType: "Order",
      entityId: order.id,
      before: { paymentStatus: order.paymentStatus },
      after: { paymentStatus: "REFUNDED", amount: params.amount, reason: params.reason },
    });

    return updated;
  });
}
