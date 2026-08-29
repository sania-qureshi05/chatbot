import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { RoleName } from "@/lib/generated/prisma/enums";

/** Every sensitive write (price change, cancel, refund, stock adjust, staff change,
 * settings change, table override, ...) writes an AuditLog row inside the same DB
 * transaction as the write itself, from the service layer — never a separate,
 * skippable step. Pass the transaction client (tx), not the top-level prisma client,
 * so the audit row can never be committed without the write it's documenting. */
export function writeAuditLog(
  tx: Prisma.TransactionClient,
  params: {
    userId: string;
    action: string;
    entityType: string;
    entityId: string;
    before?: unknown;
    after?: unknown;
  },
) {
  return tx.auditLog.create({
    data: {
      userId: params.userId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      before: params.before as Prisma.InputJsonValue,
      after: params.after as Prisma.InputJsonValue,
    },
  });
}

/** AuditLog has no restaurantId of its own — every entry belongs to a User, and every
 * User belongs to a restaurant, so scoping is via that join. Manager sees everything
 * except other users' REFUND/PRICE_CHANGE entries (their own still show), matching
 * rms-demo.jsx's AuditPage filter exactly — the docs only say "Owner, Manager
 * (limited)" without defining the limit, so the demo's specific rule wins here. */
const MANAGER_RESTRICTED_ACTIONS = ["REFUND", "PRICE_CHANGE"];

export async function listAuditLog(params: {
  restaurantId: string;
  actingUserId: string;
  actingUserRole: RoleName;
}) {
  const entries = await prisma.auditLog.findMany({
    where: { user: { restaurantId: params.restaurantId } },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  if (params.actingUserRole === "OWNER") return entries;
  return entries.filter(
    (e) => !MANAGER_RESTRICTED_ACTIONS.includes(e.action) || e.userId === params.actingUserId,
  );
}
