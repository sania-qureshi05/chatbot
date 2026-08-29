import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiErrorFromUnknown } from "@/lib/http";
import { sendToKitchen } from "@/lib/services/orders";

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/orders/[id]/send-to-kitchen">,
) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "CASHIER", "WAITER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;

  try {
    const order = await sendToKitchen(auth.session.restaurantId, id);
    return apiOk({ data: order });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
