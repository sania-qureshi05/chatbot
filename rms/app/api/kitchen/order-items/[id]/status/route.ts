import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { orderItemStatusSchema } from "@/lib/validation/kitchen";
import { advanceOrderItemStatus } from "@/lib/services/kitchen";

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/kitchen/order-items/[id]/status">,
) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "KITCHEN"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = orderItemStatusSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const order = await advanceOrderItemStatus({
      restaurantId: auth.session.restaurantId,
      orderItemId: id,
      toStatus: parsed.data.status,
    });
    return apiOk({ data: order });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
