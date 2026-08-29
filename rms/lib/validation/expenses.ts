import { z } from "zod";

export const createExpenseSchema = z.object({
  category: z.string().trim().min(1, "Category is required.").max(40),
  amount: z.number().positive("Amount must be greater than 0."),
  note: z.string().trim().max(200).optional(),
  expenseDate: z.iso.datetime({ offset: true }).optional(),
});

export const updateExpenseSchema = z.object({
  category: z.string().trim().min(1).max(40).optional(),
  amount: z.number().positive().optional(),
  note: z.string().trim().max(200).optional(),
  expenseDate: z.iso.datetime({ offset: true }).optional(),
});

export const listExpensesQuerySchema = z.object({
  category: z.string().trim().min(1).optional(),
  dateFrom: z.iso.datetime({ offset: true }).optional(),
  dateTo: z.iso.datetime({ offset: true }).optional(),
});
