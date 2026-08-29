import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";
import type { Prisma } from "@/lib/generated/prisma/client";

const PURCHASE_INCLUDE = {
  supplier: true,
  items: { include: { ingredient: true } },
} satisfies Prisma.PurchaseInclude;

export function listPurchases(restaurantId: string) {
  return prisma.purchase.findMany({
    where: { restaurantId },
    include: PURCHASE_INCLUDE,
    orderBy: { purchaseDate: "desc" },
    take: 200,
  });
}

/** Restocking flow: creates the Purchase + its line items, raises each ingredient's
 * currentStock by the purchased quantity, and overwrites costPerUnit with this
 * purchase's unit cost (last-purchase-price-wins, matching rms-demo.jsx's
 * createPurchase — not a weighted average, since neither the docs nor the demo define
 * one). Every stock increase is logged as its own PURCHASE_IN InventoryTransaction,
 * linked to the PurchaseItem it came from, same as every other stock change in this
 * build going through InventoryTransaction rather than a direct currentStock write. */
export async function createPurchase(params: {
  restaurantId: string;
  actingUserId: string;
  supplierId: string;
  lines: { ingredientId: string; quantity: number; unitCost: number }[];
}) {
  const supplier = await prisma.supplier.findFirst({
    where: { id: params.supplierId, restaurantId: params.restaurantId, deletedAt: null },
  });
  if (!supplier) {
    throw new ServiceError("VALIDATION_ERROR", "Supplier not found.", { supplierId: "invalid" });
  }

  const ingredientIds = params.lines.map((l) => l.ingredientId);
  const ingredientCount = await prisma.ingredient.count({
    where: { id: { in: ingredientIds }, restaurantId: params.restaurantId, deletedAt: null },
  });
  if (ingredientCount !== new Set(ingredientIds).size) {
    throw new ServiceError("VALIDATION_ERROR", "One or more ingredients are invalid.", {
      ingredientId: "invalid",
    });
  }

  const totalAmount = params.lines.reduce((sum, l) => sum + l.quantity * l.unitCost, 0);

  return prisma.$transaction(async (tx) => {
    const purchase = await tx.purchase.create({
      data: {
        restaurantId: params.restaurantId,
        supplierId: params.supplierId,
        createdById: params.actingUserId,
        totalAmount,
        items: {
          create: params.lines.map((l) => ({
            ingredientId: l.ingredientId,
            quantity: l.quantity,
            unitCost: l.unitCost,
          })),
        },
      },
    });

    const createdItems = await tx.purchaseItem.findMany({ where: { purchaseId: purchase.id } });
    const purchaseItemIdByIngredient = new Map(createdItems.map((i) => [i.ingredientId, i.id]));

    for (const line of params.lines) {
      const ingredient = await tx.ingredient.findUniqueOrThrow({ where: { id: line.ingredientId } });
      await tx.ingredient.update({
        where: { id: line.ingredientId },
        data: {
          currentStock: ingredient.currentStock.add(line.quantity),
          costPerUnit: line.unitCost,
        },
      });
      await tx.inventoryTransaction.create({
        data: {
          restaurantId: params.restaurantId,
          ingredientId: line.ingredientId,
          type: "PURCHASE_IN",
          quantity: line.quantity,
          purchaseItemId: purchaseItemIdByIngredient.get(line.ingredientId),
          createdById: params.actingUserId,
        },
      });
    }

    return tx.purchase.findUniqueOrThrow({ where: { id: purchase.id }, include: PURCHASE_INCLUDE });
  });
}
