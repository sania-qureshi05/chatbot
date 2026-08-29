import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";
import type { OrderSource } from "@/lib/generated/prisma/enums";

const MAPPING_INCLUDE = { menuItem: true };

export function listChannelMappings(restaurantId: string) {
  return prisma.channelMenuMapping.findMany({
    where: { restaurantId },
    include: MAPPING_INCLUDE,
    orderBy: [{ channel: "asc" }, { menuItem: { name: "asc" } }],
  });
}

export async function createChannelMapping(
  restaurantId: string,
  data: {
    menuItemId: string;
    channel: Extract<OrderSource, "ZOMATO" | "SWIGGY">;
    externalItemId: string;
    channelPrice?: number;
  },
) {
  const menuItem = await prisma.menuItem.findFirst({
    where: { id: data.menuItemId, restaurantId, deletedAt: null },
  });
  if (!menuItem) {
    throw new ServiceError("VALIDATION_ERROR", "Menu item not found.", { menuItemId: "invalid" });
  }

  const existing = await prisma.channelMenuMapping.findUnique({
    where: { channel_externalItemId: { channel: data.channel, externalItemId: data.externalItemId } },
  });
  if (existing) {
    throw new ServiceError("CONFLICT", "This external item ID is already mapped on this channel.", {
      externalItemId: "already in use",
    });
  }

  return prisma.channelMenuMapping.create({
    data: {
      restaurantId,
      menuItemId: data.menuItemId,
      channel: data.channel,
      externalItemId: data.externalItemId,
      channelPrice: data.channelPrice,
      // A mapping starts active only if the underlying item is currently orderable —
      // matches toggleAvailability's own cascade (M5+M6), so a new mapping for an
      // 86'd item doesn't silently appear live on the platform.
      isActive: menuItem.isAvailable,
    },
    include: MAPPING_INCLUDE,
  });
}

export async function updateChannelMapping(
  restaurantId: string,
  id: string,
  data: { externalItemId?: string; channelPrice?: number | null; isActive?: boolean },
) {
  const mapping = await prisma.channelMenuMapping.findFirst({ where: { id, restaurantId } });
  if (!mapping) throw new ServiceError("NOT_FOUND", "Mapping not found.");
  return prisma.channelMenuMapping.update({ where: { id }, data, include: MAPPING_INCLUDE });
}

export async function deleteChannelMapping(restaurantId: string, id: string) {
  const mapping = await prisma.channelMenuMapping.findFirst({ where: { id, restaurantId } });
  if (!mapping) throw new ServiceError("NOT_FOUND", "Mapping not found.");
  await prisma.channelMenuMapping.delete({ where: { id } });
}
