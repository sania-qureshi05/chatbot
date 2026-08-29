import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/services/auditLog";

export function getSettings(restaurantId: string) {
  return prisma.restaurant.findUniqueOrThrow({ where: { id: restaurantId } });
}

/** Owner-only per 03-user-roles.md; a sensitive write ("settings change" is explicit in
 * the kickoff's list), audit-logged inside the same transaction. Changes here only
 * affect bills computed from now on — past orders already snapshotted their totals at
 * creation time, so nothing needs to be recalculated retroactively. */
export async function updateSettings(
  restaurantId: string,
  actingUserId: string,
  data: {
    name?: string;
    address?: string;
    gstin?: string;
    taxRate?: number;
    taxInclusive?: boolean;
    serviceChargeRate?: number;
    cashierDiscountCapPercent?: number;
    autoAcceptAggregatorOrders?: boolean;
  },
) {
  const before = await prisma.restaurant.findUniqueOrThrow({ where: { id: restaurantId } });

  return prisma.$transaction(async (tx) => {
    const updated = await tx.restaurant.update({ where: { id: restaurantId }, data });
    await writeAuditLog(tx, {
      userId: actingUserId,
      action: "SETTINGS_CHANGE",
      entityType: "Restaurant",
      entityId: restaurantId,
      before: {
        name: before.name,
        taxRate: before.taxRate.toString(),
        taxInclusive: before.taxInclusive,
        serviceChargeRate: before.serviceChargeRate?.toString() ?? null,
        cashierDiscountCapPercent: before.cashierDiscountCapPercent.toString(),
        autoAcceptAggregatorOrders: before.autoAcceptAggregatorOrders,
      },
      after: data,
    });
    return updated;
  });
}
