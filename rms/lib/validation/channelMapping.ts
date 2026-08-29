import { z } from "zod";

export const createChannelMappingSchema = z.object({
  menuItemId: z.string().min(1),
  channel: z.enum(["ZOMATO", "SWIGGY"]),
  externalItemId: z.string().trim().min(1, "External item ID is required.").max(60),
  channelPrice: z.number().positive().optional(),
});

export const updateChannelMappingSchema = z.object({
  externalItemId: z.string().trim().min(1).max(60).optional(),
  channelPrice: z.number().positive().nullable().optional(),
  isActive: z.boolean().optional(),
});
