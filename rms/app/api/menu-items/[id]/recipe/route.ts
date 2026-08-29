import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { setRecipeSchema } from "@/lib/validation/inventory";
import { getRecipe, setRecipe } from "@/lib/services/inventory";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/menu-items/[id]/recipe">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;

  try {
    const lines = await getRecipe(auth.session.restaurantId, id);
    return apiOk({ data: lines });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}

export async function PUT(request: NextRequest, ctx: RouteContext<"/api/menu-items/[id]/recipe">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = setRecipeSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const lines = await setRecipe(auth.session.restaurantId, id, parsed.data.lines);
    return apiOk({ data: lines });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
