import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createModifierSchema } from "@/lib/validation/menu";
import { createModifier } from "@/lib/services/menu";

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/menu-items/[id]/modifier-groups/[groupId]/modifiers">,
) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { groupId } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = createModifierSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const modifier = await createModifier(auth.session.restaurantId, groupId, parsed.data);
    return apiOk({ data: modifier }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
