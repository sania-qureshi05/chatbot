import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiErrorFromUnknown } from "@/lib/http";
import { deleteModifierGroup } from "@/lib/services/menu";

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/menu-items/[id]/modifier-groups/[groupId]">,
) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { groupId } = await ctx.params;
  try {
    await deleteModifierGroup(auth.session.restaurantId, groupId);
    return apiOk({ ok: true });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
