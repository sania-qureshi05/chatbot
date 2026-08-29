import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { setStaffActiveSchema } from "@/lib/validation/staff";
import { setStaffActive } from "@/lib/services/staff";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/staff/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = setStaffActiveSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const user = await setStaffActive({
      restaurantId: auth.session.restaurantId,
      actingUserId: auth.session.id,
      actingUserRole: auth.session.role,
      userId: id,
      isActive: parsed.data.isActive,
    });
    return apiOk({ data: user });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
