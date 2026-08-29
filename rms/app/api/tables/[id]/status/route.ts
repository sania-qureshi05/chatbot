import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { tableStatusSchema } from "@/lib/validation/tables";
import { changeTableStatus } from "@/lib/services/tables";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/tables/[id]/status">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "CASHIER", "WAITER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = tableStatusSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const table = await changeTableStatus({
      restaurantId: auth.session.restaurantId,
      tableId: id,
      toStatus: parsed.data.status,
      actingUserId: auth.session.id,
      reason: parsed.data.reason,
    });
    return apiOk({ data: table });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
