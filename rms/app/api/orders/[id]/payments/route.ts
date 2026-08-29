import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { recordPaymentSchema } from "@/lib/validation/payments";
import { recordPayment } from "@/lib/services/payments";

export async function POST(request: NextRequest, ctx: RouteContext<"/api/orders/[id]/payments">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "CASHIER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = recordPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const order = await recordPayment({
      restaurantId: auth.session.restaurantId,
      orderId: id,
      actingUserId: auth.session.id,
      method: parsed.data.method,
      amount: parsed.data.amount,
      referenceNo: parsed.data.referenceNo,
    });
    return apiOk({ data: order }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
