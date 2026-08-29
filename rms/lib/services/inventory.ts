import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";
import { writeAuditLog } from "@/lib/services/auditLog";
import { Prisma } from "@/lib/generated/prisma/client";
import type { InventoryTxnType } from "@/lib/generated/prisma/enums";

const { Decimal } = Prisma;

// ------------------------------------------------------------------ Ingredients

export function listIngredients(restaurantId: string) {
  return prisma.ingredient.findMany({
    where: { restaurantId, deletedAt: null },
    orderBy: { name: "asc" },
  });
}

export async function createIngredient(
  restaurantId: string,
  data: { name: string; unit: string; reorderThreshold: number; costPerUnit: number },
) {
  const existing = await prisma.ingredient.findUnique({
    where: { restaurantId_name: { restaurantId, name: data.name } },
  });
  if (existing && !existing.deletedAt) {
    throw new ServiceError("CONFLICT", "An ingredient with this name already exists.", {
      name: "already in use",
    });
  }
  return prisma.ingredient.create({
    data: {
      restaurantId,
      name: data.name,
      unit: data.unit,
      reorderThreshold: data.reorderThreshold,
      costPerUnit: data.costPerUnit,
      currentStock: 0,
    },
  });
}

export async function updateIngredient(
  restaurantId: string,
  id: string,
  data: { name?: string; unit?: string; reorderThreshold?: number; costPerUnit?: number },
) {
  const ingredient = await prisma.ingredient.findFirst({
    where: { id, restaurantId, deletedAt: null },
  });
  if (!ingredient) throw new ServiceError("NOT_FOUND", "Ingredient not found.");
  return prisma.ingredient.update({ where: { id }, data });
}

export async function deleteIngredient(restaurantId: string, id: string) {
  const ingredient = await prisma.ingredient.findFirst({
    where: { id, restaurantId, deletedAt: null },
  });
  if (!ingredient) throw new ServiceError("NOT_FOUND", "Ingredient not found.");
  return prisma.ingredient.update({ where: { id }, data: { deletedAt: new Date() } });
}

export async function getLowStockIngredients(restaurantId: string) {
  const ingredients = await listIngredients(restaurantId);
  return ingredients.filter((i) => i.currentStock.lessThan(i.reorderThreshold));
}

// -------------------------------------------------------- Manual stock changes

/** Every stock change goes through InventoryTransaction — Ingredient.currentStock is
 * never written outside this function (and deductStockForOrder below). A manual
 * adjustment/wastage entry always requires a reason and is audit-logged, per the
 * kickoff's sensitive-write list ("stock adjust"). `quantity` is the signed delta:
 * positive corrects stock upward, negative (typically WASTAGE) downward — resolving
 * below zero is rejected rather than clamped, since a hand-entered adjustment being
 * silently truncated would hide a data-entry mistake instead of surfacing it. */
export async function adjustStock(params: {
  restaurantId: string;
  ingredientId: string;
  quantity: number;
  type: Extract<InventoryTxnType, "MANUAL_ADJUSTMENT" | "WASTAGE">;
  reason: string;
  actingUserId: string;
}) {
  const ingredient = await prisma.ingredient.findFirst({
    where: { id: params.ingredientId, restaurantId: params.restaurantId, deletedAt: null },
  });
  if (!ingredient) throw new ServiceError("NOT_FOUND", "Ingredient not found.");

  const delta = new Decimal(params.quantity);
  const nextStock = ingredient.currentStock.add(delta);
  if (nextStock.lessThan(0)) {
    throw new ServiceError("CONFLICT", "This adjustment would take stock below zero.");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.ingredient.update({
      where: { id: ingredient.id },
      data: { currentStock: nextStock },
    });
    await tx.inventoryTransaction.create({
      data: {
        restaurantId: params.restaurantId,
        ingredientId: ingredient.id,
        type: params.type,
        quantity: delta,
        reason: params.reason,
        createdById: params.actingUserId,
      },
    });
    await writeAuditLog(tx, {
      userId: params.actingUserId,
      action: "STOCK_ADJUST",
      entityType: "Ingredient",
      entityId: ingredient.id,
      before: { currentStock: ingredient.currentStock.toString() },
      after: { currentStock: nextStock.toString(), type: params.type, reason: params.reason },
    });
    return updated;
  });
}

/** Automatic deduction triggered when an order reaches COMPLETED (called from
 * lib/services/payments.ts's recordPayment, inside its own transaction — pass `tx`,
 * never the top-level client). Ported from prisma/seed.ts's historical-order
 * generation, which uses the exact same recipe-lookup-and-cap logic: only base-item
 * recipes (variantId null) are modeled, matching what the Menu recipe editor writes;
 * deduction is capped at whatever stock remains via Decimal.min, so an order can still
 * complete even if the kitchen ran out mid-service — the InventoryTransaction log ends
 * up honest about what was actually deducted rather than going negative. */
export async function deductStockForOrder(
  tx: Prisma.TransactionClient,
  params: { restaurantId: string; orderId: string; actingUserId: string },
) {
  const items = await tx.orderItem.findMany({
    where: { orderId: params.orderId },
    select: { menuItemId: true, quantity: true },
  });
  if (items.length === 0) return;

  const menuItemIds = [...new Set(items.map((i) => i.menuItemId))];
  const recipes = await tx.recipe.findMany({
    where: { menuItemId: { in: menuItemIds }, variantId: null },
    include: { lines: true },
  });
  const linesByMenuItem = new Map(recipes.map((r) => [r.menuItemId, r.lines]));

  const consumption = new Map<string, Prisma.Decimal>();
  for (const item of items) {
    const lines = linesByMenuItem.get(item.menuItemId);
    if (!lines) continue;
    for (const line of lines) {
      const delta = line.quantity.mul(item.quantity);
      consumption.set(line.ingredientId, (consumption.get(line.ingredientId) ?? new Decimal(0)).add(delta));
    }
  }

  for (const [ingredientId, qty] of consumption) {
    const ingredient = await tx.ingredient.findUnique({ where: { id: ingredientId } });
    if (!ingredient) continue;
    const deduction = Decimal.min(qty, ingredient.currentStock);
    if (deduction.lessThanOrEqualTo(0)) continue;

    await tx.ingredient.update({
      where: { id: ingredientId },
      data: { currentStock: ingredient.currentStock.sub(deduction) },
    });
    await tx.inventoryTransaction.create({
      data: {
        restaurantId: params.restaurantId,
        ingredientId,
        type: "SALE_DEDUCTION",
        quantity: deduction.negated(),
        orderId: params.orderId,
        createdById: params.actingUserId,
      },
    });
  }
}

// -------------------------------------------------------------------- Transactions

export function listInventoryTransactions(
  restaurantId: string,
  filters: { ingredientId?: string; type?: InventoryTxnType } = {},
) {
  return prisma.inventoryTransaction.findMany({
    where: {
      restaurantId,
      ...(filters.ingredientId ? { ingredientId: filters.ingredientId } : {}),
      ...(filters.type ? { type: filters.type } : {}),
    },
    include: { ingredient: true, createdBy: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
}

// -------------------------------------------------------------------------- Recipe

export async function getRecipe(restaurantId: string, menuItemId: string) {
  const menuItem = await prisma.menuItem.findFirst({
    where: { id: menuItemId, restaurantId, deletedAt: null },
  });
  if (!menuItem) throw new ServiceError("NOT_FOUND", "Menu item not found.");

  const recipe = await prisma.recipe.findFirst({
    where: { menuItemId, variantId: null },
    include: { lines: { include: { ingredient: true } } },
  });
  return recipe?.lines ?? [];
}

/** Full replacement, same pattern as M7's updateOrderItems — simpler semantics for a
 * short ingredient list than diffing add/remove. Only the base recipe (variantId
 * null) is editable; per-variant recipes aren't modeled in this build's UI (the demo
 * never models them either — every seeded recipe is base-item-only). */
export async function setRecipe(
  restaurantId: string,
  menuItemId: string,
  lines: { ingredientId: string; quantity: number }[],
) {
  const menuItem = await prisma.menuItem.findFirst({
    where: { id: menuItemId, restaurantId, deletedAt: null },
  });
  if (!menuItem) throw new ServiceError("NOT_FOUND", "Menu item not found.");

  if (lines.length > 0) {
    const ids = lines.map((l) => l.ingredientId);
    const count = await prisma.ingredient.count({
      where: { id: { in: ids }, restaurantId, deletedAt: null },
    });
    if (count !== new Set(ids).size) {
      throw new ServiceError("VALIDATION_ERROR", "One or more ingredients are invalid.", {
        ingredientId: "invalid",
      });
    }
  }

  return prisma.$transaction(async (tx) => {
    let recipe = await tx.recipe.findFirst({ where: { menuItemId, variantId: null } });
    if (!recipe) {
      recipe = await tx.recipe.create({ data: { menuItemId } });
    }
    await tx.recipeIngredient.deleteMany({ where: { recipeId: recipe.id } });
    if (lines.length > 0) {
      await tx.recipeIngredient.createMany({
        data: lines.map((l) => ({
          recipeId: recipe.id,
          ingredientId: l.ingredientId,
          quantity: l.quantity,
        })),
      });
    }
    return tx.recipeIngredient.findMany({
      where: { recipeId: recipe.id },
      include: { ingredient: true },
    });
  });
}
