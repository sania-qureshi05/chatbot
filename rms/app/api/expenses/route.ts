import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createExpenseSchema, listExpensesQuerySchema } from "@/lib/validation/expenses";
import { listExpenses, createExpense } from "@/lib/services/expenses";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const parsedQuery = listExpensesQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  const filters = parsedQuery.success ? parsedQuery.data : {};

  const expenses = await listExpenses(auth.session.restaurantId, {
    category: filters.category,
    dateFrom: filters.dateFrom ? new Date(filters.dateFrom) : undefined,
    dateTo: filters.dateTo ? new Date(filters.dateTo) : undefined,
  });
  return apiOk({ data: expenses });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const expense = await createExpense(auth.session.restaurantId, auth.session.id, {
      category: parsed.data.category,
      amount: parsed.data.amount,
      note: parsed.data.note,
      expenseDate: parsed.data.expenseDate ? new Date(parsed.data.expenseDate) : undefined,
    });
    return apiOk({ data: expense }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
