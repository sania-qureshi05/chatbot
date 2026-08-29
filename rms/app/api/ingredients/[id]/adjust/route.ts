import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { adjustStockSchema } from "@/lib/validation/inventory";
import { adjustStock } from "@/lib/services/inventory";

export async function POST(request: NextRequest, ctx: RouteContext<"/api/ingredients/[id]/adjust">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = adjustStockSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const ingredient = await adjustStock({
      restaurantId: auth.session.restaurantId,
      ingredientId: id,
      quantity: parsed.data.quantity,
      type: parsed.data.type,
      reason: parsed.data.reason,
      actingUserId: auth.session.id,
    });
    return apiOk({ data: ingredient });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
