import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { refundOrderSchema } from "@/lib/validation/payments";
import { refundOrder } from "@/lib/services/payments";

export async function POST(request: NextRequest, ctx: RouteContext<"/api/orders/[id]/refund">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "CASHIER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = refundOrderSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const order = await refundOrder({
      restaurantId: auth.session.restaurantId,
      orderId: id,
      actingUserId: auth.session.id,
      method: parsed.data.method,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
    });
    return apiOk({ data: order });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
