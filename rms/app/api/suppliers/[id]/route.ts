import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { updateSupplierSchema } from "@/lib/validation/purchases";
import { updateSupplier, deleteSupplier } from "@/lib/services/suppliers";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/suppliers/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = updateSupplierSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const supplier = await updateSupplier(auth.session.restaurantId, id, parsed.data);
    return apiOk({ data: supplier });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/suppliers/[id]">) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;

  try {
    const supplier = await deleteSupplier(auth.session.restaurantId, id);
    return apiOk({ data: supplier });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
