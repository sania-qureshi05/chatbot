import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";
import { writeAuditLog } from "@/lib/services/auditLog";
import type { TableStatus } from "@/lib/generated/prisma/enums";

/** Table state machine: AVAILABLE -> OCCUPIED -> BILLING -> AVAILABLE, plus RESERVED
 * as a pre-seating state. Anything outside this graph requires a reason and is
 * logged as a manual override — see changeTableStatus. */
const TABLE_TRANSITIONS: Record<TableStatus, TableStatus[]> = {
  AVAILABLE: ["OCCUPIED", "RESERVED"],
  OCCUPIED: ["BILLING", "AVAILABLE"],
  BILLING: ["AVAILABLE"],
  RESERVED: ["OCCUPIED", "AVAILABLE"],
};

/** Pure and exhaustively unit-testable, independent of the DB/active-order check. */
export function isValidTableTransition(from: TableStatus, to: TableStatus): boolean {
  if (from === to) return true;
  return TABLE_TRANSITIONS[from]?.includes(to) ?? false;
}

export async function listTableSections(restaurantId: string) {
  return prisma.tableSection.findMany({
    where: { restaurantId },
    include: { tables: { where: { deletedAt: null }, orderBy: { name: "asc" } } },
    orderBy: { name: "asc" },
  });
}

export async function createTableSection(restaurantId: string, name: string) {
  const existing = await prisma.tableSection.findUnique({
    where: { restaurantId_name: { restaurantId, name } },
  });
  if (existing) {
    throw new ServiceError("CONFLICT", "A section with this name already exists.", {
      name: "already in use",
    });
  }
  return prisma.tableSection.create({ data: { restaurantId, name } });
}

export async function updateTableSection(restaurantId: string, sectionId: string, name: string) {
  const section = await prisma.tableSection.findFirst({
    where: { id: sectionId, restaurantId },
  });
  if (!section) throw new ServiceError("NOT_FOUND", "Section not found.");

  const existing = await prisma.tableSection.findUnique({
    where: { restaurantId_name: { restaurantId, name } },
  });
  if (existing && existing.id !== sectionId) {
    throw new ServiceError("CONFLICT", "A section with this name already exists.", {
      name: "already in use",
    });
  }

  return prisma.tableSection.update({ where: { id: sectionId }, data: { name } });
}

export async function deleteTableSection(restaurantId: string, sectionId: string) {
  const section = await prisma.tableSection.findFirst({
    where: { id: sectionId, restaurantId },
    // Every table ever created in this section, soft-deleted or not: TableSection has
    // no deletedAt of its own (it's hard-deleted below), and RestaurantTable.sectionId
    // is a real FK — a soft-deleted table row still references it, so the delete would
    // fail at the DB level even though listTableSections/listTables no longer show it.
    include: { tables: true },
  });
  if (!section) throw new ServiceError("NOT_FOUND", "Section not found.");
  if (section.tables.length > 0) {
    throw new ServiceError(
      "CONFLICT",
      "This section has had tables in it and can't be deleted — rename it instead.",
    );
  }
  await prisma.tableSection.delete({ where: { id: sectionId } });
}

export async function listTables(restaurantId: string, sectionId?: string) {
  return prisma.restaurantTable.findMany({
    where: { restaurantId, deletedAt: null, ...(sectionId ? { sectionId } : {}) },
    include: { section: true },
    orderBy: { name: "asc" },
  });
}

export async function createTable(params: {
  restaurantId: string;
  sectionId: string;
  name: string;
  capacity: number;
}) {
  const section = await prisma.tableSection.findFirst({
    where: { id: params.sectionId, restaurantId: params.restaurantId },
  });
  if (!section) throw new ServiceError("NOT_FOUND", "Section not found.");

  const existing = await prisma.restaurantTable.findUnique({
    where: { restaurantId_name: { restaurantId: params.restaurantId, name: params.name } },
  });
  if (existing) {
    throw new ServiceError("CONFLICT", "A table with this name already exists.", {
      name: "already in use",
    });
  }

  return prisma.restaurantTable.create({
    data: {
      restaurantId: params.restaurantId,
      sectionId: params.sectionId,
      name: params.name,
      capacity: params.capacity,
    },
  });
}

export async function updateTable(
  restaurantId: string,
  tableId: string,
  data: { name?: string; capacity?: number; sectionId?: string },
) {
  const table = await prisma.restaurantTable.findFirst({
    where: { id: tableId, restaurantId, deletedAt: null },
  });
  if (!table) throw new ServiceError("NOT_FOUND", "Table not found.");

  return prisma.restaurantTable.update({ where: { id: tableId }, data });
}

export async function deleteTable(restaurantId: string, tableId: string) {
  const table = await prisma.restaurantTable.findFirst({
    where: { id: tableId, restaurantId, deletedAt: null },
  });
  if (!table) throw new ServiceError("NOT_FOUND", "Table not found.");
  if (table.status !== "AVAILABLE") {
    throw new ServiceError("CONFLICT", "Cannot remove a table that isn't Available.");
  }
  // Hard-deletable per 05-database-architecture.md (configuration-only, no
  // historical dependency) — soft delete anyway, since Order.tableId references it
  // and past orders must keep resolving.
  return prisma.restaurantTable.update({ where: { id: tableId }, data: { deletedAt: new Date() } });
}

export async function changeTableStatus(params: {
  restaurantId: string;
  tableId: string;
  toStatus: TableStatus;
  actingUserId: string;
  reason?: string;
}) {
  const table = await prisma.restaurantTable.findFirst({
    where: { id: params.tableId, restaurantId: params.restaurantId, deletedAt: null },
  });
  if (!table) throw new ServiceError("NOT_FOUND", "Table not found.");

  if (table.status === params.toStatus) return table;

  if (params.toStatus === "BILLING") {
    const activeOrder = await prisma.order.findFirst({
      where: { tableId: table.id, status: { notIn: ["COMPLETED", "CANCELLED"] } },
    });
    if (!activeOrder) {
      throw new ServiceError("CONFLICT", "Cannot set table to Billing with no active order.");
    }
  }

  const isValid = isValidTableTransition(table.status, params.toStatus);

  if (!isValid) {
    if (!params.reason || params.reason.trim().length < 3) {
      throw new ServiceError(
        "CONFLICT",
        `Invalid transition ${table.status} → ${params.toStatus}. A reason (min 3 characters) is required to override.`,
      );
    }
    return prisma.$transaction(async (tx) => {
      const updated = await tx.restaurantTable.update({
        where: { id: table.id },
        data: { status: params.toStatus },
      });
      await writeAuditLog(tx, {
        userId: params.actingUserId,
        action: "TABLE_OVERRIDE",
        entityType: "RestaurantTable",
        entityId: table.id,
        before: { status: table.status },
        after: { status: params.toStatus, reason: params.reason },
      });
      return updated;
    });
  }

  return prisma.restaurantTable.update({
    where: { id: table.id },
    data: { status: params.toStatus },
  });
}
