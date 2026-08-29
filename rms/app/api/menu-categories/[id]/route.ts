import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { updateCategorySchema } from "@/lib/validation/menu";
import { updateCategory, deleteCategory } from "@/lib/services/menu";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/menu-categories/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = updateCategorySchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const category = await updateCategory(auth.session.restaurantId, id, parsed.data);
    return apiOk({ data: category });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/menu-categories/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  try {
    await deleteCategory(auth.session.restaurantId, id);
    return apiOk({ ok: true });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
