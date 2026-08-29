import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { updateExpenseSchema } from "@/lib/validation/expenses";
import { updateExpense, deleteExpense } from "@/lib/services/expenses";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/expenses/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = updateExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const expense = await updateExpense(auth.session.restaurantId, id, {
      category: parsed.data.category,
      amount: parsed.data.amount,
      note: parsed.data.note,
      expenseDate: parsed.data.expenseDate ? new Date(parsed.data.expenseDate) : undefined,
    });
    return apiOk({ data: expense });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/expenses/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;

  try {
    await deleteExpense(auth.session.restaurantId, id);
    return apiOk({ data: { id } });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
