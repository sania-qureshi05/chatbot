import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { updateItemSchema } from "@/lib/validation/menu";
import { getItem, updateItem, deleteItem, toggleAvailability } from "@/lib/services/menu";

const READ_ROLES = ["OWNER", "MANAGER", "CASHIER", "WAITER", "KITCHEN"] as const;

export async function GET(request: NextRequest, ctx: RouteContext<"/api/menu-items/[id]">) {
  const auth = await requireRole(request, [...READ_ROLES]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  try {
    const item = await getItem(auth.session.restaurantId, id);
    return apiOk({ data: item });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/menu-items/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = updateItemSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    // isAvailable goes through the dedicated cascade (also flips ChannelMenuMapping),
    // any other fields in the same request go through the plain update.
    const { isAvailable, ...rest } = parsed.data;
    let item = await updateItem(auth.session.restaurantId, id, auth.session.id, rest);
    if (isAvailable !== undefined && isAvailable !== item.isAvailable) {
      item = await toggleAvailability(auth.session.restaurantId, id);
    }
    return apiOk({ data: item });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/menu-items/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  try {
    await deleteItem(auth.session.restaurantId, id, auth.session.id);
    return apiOk({ ok: true });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
