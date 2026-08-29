import { z } from "zod";

export const createTableSectionSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(50),
});

export const createTableSchema = z.object({
  sectionId: z.string().min(1, "Section is required."),
  name: z.string().trim().min(1, "Name is required.").max(20),
  capacity: z.number().int().min(1, "Capacity must be at least 1.").max(50),
});

export const updateTableSchema = z.object({
  name: z.string().trim().min(1).max(20).optional(),
  capacity: z.number().int().min(1).max(50).optional(),
  sectionId: z.string().min(1).optional(),
});

export const tableStatusSchema = z.object({
  status: z.enum(["AVAILABLE", "OCCUPIED", "BILLING", "RESERVED"]),
  reason: z.string().trim().min(3).optional(),
});
