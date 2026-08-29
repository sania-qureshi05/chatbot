import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createVariantSchema } from "@/lib/validation/menu";
import { createVariant } from "@/lib/services/menu";

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/menu-items/[id]/variants">,
) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = createVariantSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const variant = await createVariant(auth.session.restaurantId, id, parsed.data);
    return apiOk({ data: variant }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
