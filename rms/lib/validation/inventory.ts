import { z } from "zod";

export const createIngredientSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(60),
  unit: z.string().trim().min(1, "Unit is required.").max(10),
  reorderThreshold: z.number().min(0).default(0),
  costPerUnit: z.number().min(0).default(0),
});

export const updateIngredientSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  unit: z.string().trim().min(1).max(10).optional(),
  reorderThreshold: z.number().min(0).optional(),
  costPerUnit: z.number().min(0).optional(),
});

export const adjustStockSchema = z.object({
  quantity: z.number().refine((v) => v !== 0, "Quantity must not be zero."),
  type: z.enum(["MANUAL_ADJUSTMENT", "WASTAGE"]),
  reason: z.string().trim().min(3, "A reason is required (min 3 characters)."),
});

export const setRecipeSchema = z.object({
  lines: z.array(
    z.object({
      ingredientId: z.string().min(1),
      quantity: z.number().positive(),
    }),
  ),
});
