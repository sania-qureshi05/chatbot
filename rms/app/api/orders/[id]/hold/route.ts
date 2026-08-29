import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { holdOrderSchema } from "@/lib/validation/orders";
import { holdOrder } from "@/lib/services/orders";

export async function POST(request: NextRequest, ctx: RouteContext<"/api/orders/[id]/hold">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "CASHIER", "WAITER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = holdOrderSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const order = await holdOrder({
      restaurantId: auth.session.restaurantId,
      orderId: id,
      actingUserId: auth.session.id,
      reason: parsed.data.reason,
    });
    return apiOk({ data: order });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
