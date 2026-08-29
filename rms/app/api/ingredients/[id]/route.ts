import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { updateIngredientSchema } from "@/lib/validation/inventory";
import { updateIngredient, deleteIngredient } from "@/lib/services/inventory";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/ingredients/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = updateIngredientSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const ingredient = await updateIngredient(auth.session.restaurantId, id, parsed.data);
    return apiOk({ data: ingredient });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/ingredients/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;

  try {
    const ingredient = await deleteIngredient(auth.session.restaurantId, id);
    return apiOk({ data: ingredient });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
