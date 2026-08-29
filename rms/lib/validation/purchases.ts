import { z } from "zod";

export const createSupplierSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(80),
  contactName: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(30).optional(),
});

export const updateSupplierSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  contactName: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(30).optional(),
});

export const createPurchaseSchema = z.object({
  supplierId: z.string().min(1, "Supplier is required."),
  lines: z
    .array(
      z.object({
        ingredientId: z.string().min(1),
        quantity: z.number().positive(),
        unitCost: z.number().min(0),
      }),
    )
    .min(1, "Add at least one line item."),
});
