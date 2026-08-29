import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiErrorFromUnknown } from "@/lib/http";
import { deleteModifier } from "@/lib/services/menu";

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/menu-items/[id]/modifier-groups/[groupId]/modifiers/[modifierId]">,
) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { modifierId } = await ctx.params;
  try {
    await deleteModifier(auth.session.restaurantId, modifierId);
    return apiOk({ ok: true });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
