import type { Prisma } from "@/lib/generated/prisma/client";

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
