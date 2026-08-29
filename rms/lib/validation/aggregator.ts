import { z } from "zod";

export const aggregatorWebhookSchema = z.object({
  externalOrderId: z.string().trim().min(1),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        externalItemId: z.string().trim().min(1),
        quantity: z.number().int().min(1).max(50),
        notes: z.string().trim().max(200).optional(),
      }),
    )
    .min(1, "Order must have at least one item."),
});
