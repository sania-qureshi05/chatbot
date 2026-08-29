import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { updateChannelMappingSchema } from "@/lib/validation/channelMapping";
import { updateChannelMapping, deleteChannelMapping } from "@/lib/services/channelMapping";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/channel-mappings/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = updateChannelMappingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const mapping = await updateChannelMapping(auth.session.restaurantId, id, parsed.data);
    return apiOk({ data: mapping });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/channel-mappings/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  try {
    await deleteChannelMapping(auth.session.restaurantId, id);
    return apiOk({ ok: true });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
