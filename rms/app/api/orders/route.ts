import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createOrderSchema } from "@/lib/validation/orders";
import { createOrder } from "@/lib/services/orders";

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "CASHIER", "WAITER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const order = await createOrder({
      restaurantId: auth.session.restaurantId,
      actingUserId: auth.session.id,
      orderType: parsed.data.orderType,
      tableId: parsed.data.tableId,
      items: parsed.data.items,
      notes: parsed.data.notes,
    });
    return apiOk({ data: order }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
