import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";

export function listExpenses(
  restaurantId: string,
  filters: { category?: string; dateFrom?: Date; dateTo?: Date } = {},
) {
  return prisma.expense.findMany({
    where: {
      restaurantId,
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.dateFrom || filters.dateTo
        ? {
            expenseDate: {
              ...(filters.dateFrom ? { gte: filters.dateFrom } : {}),
              ...(filters.dateTo ? { lte: filters.dateTo } : {}),
            },
          }
        : {}),
    },
    orderBy: { expenseDate: "desc" },
    take: 200,
  });
}

export async function createExpense(
  restaurantId: string,
  actingUserId: string,
  data: { category: string; amount: number; note?: string; expenseDate?: Date },
) {
  return prisma.expense.create({
    data: {
      restaurantId,
      createdById: actingUserId,
      category: data.category,
      amount: data.amount,
      note: data.note,
      expenseDate: data.expenseDate ?? new Date(),
    },
  });
}

export async function updateExpense(
  restaurantId: string,
  id: string,
  data: { category?: string; amount?: number; note?: string; expenseDate?: Date },
) {
  const expense = await prisma.expense.findFirst({ where: { id, restaurantId } });
  if (!expense) throw new ServiceError("NOT_FOUND", "Expense not found.");
  return prisma.expense.update({ where: { id }, data });
}

export async function deleteExpense(restaurantId: string, id: string) {
  const expense = await prisma.expense.findFirst({ where: { id, restaurantId } });
  if (!expense) throw new ServiceError("NOT_FOUND", "Expense not found.");
  await prisma.expense.delete({ where: { id } });
}
