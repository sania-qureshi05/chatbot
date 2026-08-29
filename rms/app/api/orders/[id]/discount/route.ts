import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { applyDiscountSchema } from "@/lib/validation/orders";
import { applyDiscount } from "@/lib/services/orders";

export async function POST(request: NextRequest, ctx: RouteContext<"/api/orders/[id]/discount">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "CASHIER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = applyDiscountSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const order = await applyDiscount({
      restaurantId: auth.session.restaurantId,
      orderId: id,
      actingUserId: auth.session.id,
      discountType: parsed.data.discountType,
      discountValue: parsed.data.discountValue,
      reason: parsed.data.reason,
    });
    return apiOk({ data: order });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
