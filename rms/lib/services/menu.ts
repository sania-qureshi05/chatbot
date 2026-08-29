import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";
import { writeAuditLog } from "@/lib/services/auditLog";

// ------------------------------------------------------------------ Categories

export function listCategories(restaurantId: string) {
  return prisma.menuCategory.findMany({
    where: { restaurantId, deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}

export async function createCategory(
  restaurantId: string,
  data: { name: string; sortOrder?: number },
) {
  const existing = await prisma.menuCategory.findUnique({
    where: { restaurantId_name: { restaurantId, name: data.name } },
  });
  if (existing && !existing.deletedAt) {
    throw new ServiceError("CONFLICT", "A category with this name already exists.", {
      name: "already in use",
    });
  }
  return prisma.menuCategory.create({
    data: { restaurantId, name: data.name, sortOrder: data.sortOrder ?? 0 },
  });
}

export async function updateCategory(
  restaurantId: string,
  id: string,
  data: { name?: string; sortOrder?: number },
) {
  const category = await prisma.menuCategory.findFirst({
    where: { id, restaurantId, deletedAt: null },
  });
  if (!category) throw new ServiceError("NOT_FOUND", "Category not found.");
  return prisma.menuCategory.update({ where: { id }, data });
}

export async function deleteCategory(restaurantId: string, id: string) {
  const category = await prisma.menuCategory.findFirst({
    where: { id, restaurantId, deletedAt: null },
  });
  if (!category) throw new ServiceError("NOT_FOUND", "Category not found.");

  const itemCount = await prisma.menuItem.count({ where: { categoryId: id, deletedAt: null } });
  if (itemCount > 0) {
    throw new ServiceError(
      "CONFLICT",
      "Move or remove this category's items first — deleting it would leave them without a category.",
    );
  }

  return prisma.menuCategory.update({ where: { id }, data: { deletedAt: new Date() } });
}

// ----------------------------------------------------------------------- Items

const ITEM_INCLUDE = {
  variants: { where: { deletedAt: null }, orderBy: { name: "asc" as const } },
  modifierGroups: { include: { modifiers: true } },
  channelMenuMappings: true,
};

export function listItems(restaurantId: string, params: { categoryId?: string } = {}) {
  return prisma.menuItem.findMany({
    where: {
      restaurantId,
      deletedAt: null,
      ...(params.categoryId ? { categoryId: params.categoryId } : {}),
    },
    include: ITEM_INCLUDE,
    orderBy: { name: "asc" },
  });
}

export async function getItem(restaurantId: string, id: string) {
  const item = await prisma.menuItem.findFirst({
    where: { id, restaurantId, deletedAt: null },
    include: ITEM_INCLUDE,
  });
  if (!item) throw new ServiceError("NOT_FOUND", "Menu item not found.");
  return item;
}

export async function createItem(
  restaurantId: string,
  data: {
    categoryId: string;
    name: string;
    description?: string;
    basePrice: number;
    imageUrl?: string;
  },
) {
  const category = await prisma.menuCategory.findFirst({
    where: { id: data.categoryId, restaurantId, deletedAt: null },
  });
  if (!category)
    throw new ServiceError("VALIDATION_ERROR", "Category not found.", { categoryId: "invalid" });

  return prisma.menuItem.create({
    data: {
      restaurantId,
      categoryId: data.categoryId,
      name: data.name,
      description: data.description,
      basePrice: data.basePrice,
      imageUrl: data.imageUrl || null,
    },
    include: ITEM_INCLUDE,
  });
}

export async function updateItem(
  restaurantId: string,
  id: string,
  actingUserId: string,
  data: {
    categoryId?: string;
    name?: string;
    description?: string;
    basePrice?: number;
    imageUrl?: string;
    isAvailable?: boolean;
  },
) {
  const item = await prisma.menuItem.findFirst({ where: { id, restaurantId, deletedAt: null } });
  if (!item) throw new ServiceError("NOT_FOUND", "Menu item not found.");

  if (data.categoryId) {
    const category = await prisma.menuCategory.findFirst({
      where: { id: data.categoryId, restaurantId, deletedAt: null },
    });
    if (!category) {
      throw new ServiceError("VALIDATION_ERROR", "Category not found.", { categoryId: "invalid" });
    }
  }

  const priceChanged = data.basePrice !== undefined && Number(item.basePrice) !== data.basePrice;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.menuItem.update({
      where: { id },
      data: {
        ...data,
        imageUrl: data.imageUrl !== undefined ? data.imageUrl || null : undefined,
      },
      include: ITEM_INCLUDE,
    });

    if (priceChanged) {
      await writeAuditLog(tx, {
        userId: actingUserId,
        action: "PRICE_CHANGE",
        entityType: "MenuItem",
        entityId: id,
        before: { basePrice: item.basePrice.toString() },
        after: { basePrice: updated.basePrice.toString() },
      });
    }

    return updated;
  });
}

/** Flips availability and cascades to every linked ChannelMenuMapping, per
 * 04-system-architecture.md's aggregator menu-sync note: an item 86'd in-house must
 * stop showing as orderable on Zomato/Swiggy immediately, not on the next sync. */
export async function toggleAvailability(restaurantId: string, id: string) {
  const item = await prisma.menuItem.findFirst({ where: { id, restaurantId, deletedAt: null } });
  if (!item) throw new ServiceError("NOT_FOUND", "Menu item not found.");

  const nextAvailable = !item.isAvailable;
  return prisma.$transaction(async (tx) => {
    await tx.menuItem.update({ where: { id }, data: { isAvailable: nextAvailable } });
    await tx.channelMenuMapping.updateMany({
      where: { menuItemId: id },
      data: { isActive: nextAvailable },
    });
    // Re-fetch with the include after both writes land, so the returned payload's
    // nested channelMenuMappings reflect the cascade, not a pre-cascade snapshot.
    return tx.menuItem.findUniqueOrThrow({ where: { id }, include: ITEM_INCLUDE });
  });
}

export async function deleteItem(restaurantId: string, id: string, actingUserId: string) {
  const item = await prisma.menuItem.findFirst({ where: { id, restaurantId, deletedAt: null } });
  if (!item) throw new ServiceError("NOT_FOUND", "Menu item not found.");

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.menuItem.update({ where: { id }, data: { deletedAt: new Date() } });
    await writeAuditLog(tx, {
      userId: actingUserId,
      action: "MENU_DELETE",
      entityType: "MenuItem",
      entityId: id,
      before: { name: item.name, basePrice: item.basePrice.toString() },
      after: null,
    });
    return deleted;
  });
}

// -------------------------------------------------------------------- Variants

export async function createVariant(
  restaurantId: string,
  menuItemId: string,
  data: { name: string; priceDelta: number },
) {
  const item = await prisma.menuItem.findFirst({
    where: { id: menuItemId, restaurantId, deletedAt: null },
  });
  if (!item) throw new ServiceError("NOT_FOUND", "Menu item not found.");

  const existing = await prisma.menuVariant.findUnique({
    where: { menuItemId_name: { menuItemId, name: data.name } },
  });
  if (existing && !existing.deletedAt) {
    throw new ServiceError("CONFLICT", "A variant with this name already exists.", {
      name: "already in use",
    });
  }

  return prisma.menuVariant.create({
    data: { menuItemId, name: data.name, priceDelta: data.priceDelta },
  });
}

export async function updateVariant(
  restaurantId: string,
  variantId: string,
  data: { name?: string; priceDelta?: number },
) {
  const variant = await prisma.menuVariant.findFirst({
    where: { id: variantId, deletedAt: null, menuItem: { restaurantId, deletedAt: null } },
  });
  if (!variant) throw new ServiceError("NOT_FOUND", "Variant not found.");
  return prisma.menuVariant.update({ where: { id: variantId }, data });
}

export async function deleteVariant(restaurantId: string, variantId: string) {
  const variant = await prisma.menuVariant.findFirst({
    where: { id: variantId, deletedAt: null, menuItem: { restaurantId, deletedAt: null } },
  });
  if (!variant) throw new ServiceError("NOT_FOUND", "Variant not found.");
  return prisma.menuVariant.update({ where: { id: variantId }, data: { deletedAt: new Date() } });
}

// ------------------------------------------------------------ Modifier groups

export async function createModifierGroup(
  restaurantId: string,
  menuItemId: string,
  data: { name: string; minSelect: number; maxSelect: number },
) {
  const item = await prisma.menuItem.findFirst({
    where: { id: menuItemId, restaurantId, deletedAt: null },
  });
  if (!item) throw new ServiceError("NOT_FOUND", "Menu item not found.");

  return prisma.modifierGroup.create({
    data: { menuItemId, name: data.name, minSelect: data.minSelect, maxSelect: data.maxSelect },
    include: { modifiers: true },
  });
}

export async function deleteModifierGroup(restaurantId: string, groupId: string) {
  const group = await prisma.modifierGroup.findFirst({
    where: { id: groupId, menuItem: { restaurantId, deletedAt: null } },
  });
  if (!group) throw new ServiceError("NOT_FOUND", "Modifier group not found.");
  await prisma.modifierGroup.delete({ where: { id: groupId } });
}

export async function createModifier(
  restaurantId: string,
  groupId: string,
  data: { name: string; priceDelta: number },
) {
  const group = await prisma.modifierGroup.findFirst({
    where: { id: groupId, menuItem: { restaurantId, deletedAt: null } },
  });
  if (!group) throw new ServiceError("NOT_FOUND", "Modifier group not found.");

  return prisma.modifier.create({
    data: { modifierGroupId: groupId, name: data.name, priceDelta: data.priceDelta },
  });
}

export async function deleteModifier(restaurantId: string, modifierId: string) {
  const modifier = await prisma.modifier.findFirst({
    where: { id: modifierId, group: { menuItem: { restaurantId, deletedAt: null } } },
  });
  if (!modifier) throw new ServiceError("NOT_FOUND", "Modifier not found.");
  await prisma.modifier.delete({ where: { id: modifierId } });
}
