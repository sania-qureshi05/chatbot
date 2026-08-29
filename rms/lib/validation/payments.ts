import { z } from "zod";

export const recordPaymentSchema = z.object({
  method: z.enum(["CASH", "CARD", "UPI", "OTHER"]),
  amount: z.number().positive("Amount must be greater than 0."),
  referenceNo: z.string().trim().max(100).optional(),
});

export const refundOrderSchema = z.object({
  method: z.enum(["CASH", "CARD", "UPI", "OTHER"]),
  amount: z.number().positive("Amount must be greater than 0."),
  reason: z.string().trim().min(3, "A reason is required (min 3 characters)."),
});
