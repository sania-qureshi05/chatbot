import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { updateVariantSchema } from "@/lib/validation/menu";
import { updateVariant, deleteVariant } from "@/lib/services/menu";

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/menu-items/[id]/variants/[variantId]">,
) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { variantId } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = updateVariantSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const variant = await updateVariant(auth.session.restaurantId, variantId, parsed.data);
    return apiOk({ data: variant });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/menu-items/[id]/variants/[variantId]">,
) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { variantId } = await ctx.params;
  try {
    await deleteVariant(auth.session.restaurantId, variantId);
    return apiOk({ ok: true });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
