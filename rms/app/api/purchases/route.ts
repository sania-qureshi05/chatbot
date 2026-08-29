import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createPurchaseSchema } from "@/lib/validation/purchases";
import { listPurchases, createPurchase } from "@/lib/services/purchases";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const purchases = await listPurchases(auth.session.restaurantId);
  return apiOk({ data: purchases });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createPurchaseSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const purchase = await createPurchase({
      restaurantId: auth.session.restaurantId,
      actingUserId: auth.session.id,
      supplierId: parsed.data.supplierId,
      lines: parsed.data.lines,
    });
    return apiOk({ data: purchase }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
