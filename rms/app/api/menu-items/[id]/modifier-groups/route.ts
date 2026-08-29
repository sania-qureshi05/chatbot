import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createModifierGroupSchema } from "@/lib/validation/menu";
import { createModifierGroup } from "@/lib/services/menu";

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/menu-items/[id]/modifier-groups">,
) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = createModifierGroupSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const group = await createModifierGroup(auth.session.restaurantId, id, parsed.data);
    return apiOk({ data: group }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
