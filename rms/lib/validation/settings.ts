import { z } from "zod";

export const updateSettingsSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  address: z.string().trim().max(200).optional(),
  gstin: z.string().trim().max(20).optional(),
  taxRate: z.number().min(0).max(100).optional(),
  taxInclusive: z.boolean().optional(),
  serviceChargeRate: z.number().min(0).max(100).optional(),
  cashierDiscountCapPercent: z.number().min(0).max(100).optional(),
  autoAcceptAggregatorOrders: z.boolean().optional(),
});
