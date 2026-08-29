import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { updateTableSchema } from "@/lib/validation/tables";
import { updateTable, deleteTable } from "@/lib/services/tables";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/tables/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = updateTableSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const table = await updateTable(auth.session.restaurantId, id, parsed.data);
    return apiOk({ data: table });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/tables/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  try {
    await deleteTable(auth.session.restaurantId, id);
    return apiOk({ ok: true });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
