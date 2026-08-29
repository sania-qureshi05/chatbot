import { z } from "zod";

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(50),
  sortOrder: z.number().int().optional(),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(1).max(50).optional(),
  sortOrder: z.number().int().optional(),
});

export const createItemSchema = z.object({
  categoryId: z.string().min(1, "Category is required."),
  name: z.string().trim().min(1, "Name is required.").max(100),
  description: z.string().trim().max(500).optional(),
  basePrice: z.number().positive("Price must be greater than 0."),
  imageUrl: z.string().trim().url("Enter a valid URL.").optional().or(z.literal("")),
});

export const updateItemSchema = z.object({
  categoryId: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(500).optional(),
  basePrice: z.number().positive("Price must be greater than 0.").optional(),
  imageUrl: z.string().trim().url("Enter a valid URL.").optional().or(z.literal("")),
  isAvailable: z.boolean().optional(),
});

export const createVariantSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(30),
  priceDelta: z.number(),
});

export const updateVariantSchema = z.object({
  name: z.string().trim().min(1).max(30).optional(),
  priceDelta: z.number().optional(),
});

export const createModifierGroupSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(50),
  minSelect: z.number().int().min(0).default(0),
  maxSelect: z.number().int().min(1).default(1),
});

export const createModifierSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(50),
  priceDelta: z.number(),
});
