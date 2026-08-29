import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createSupplierSchema } from "@/lib/validation/purchases";
import { listSuppliers, createSupplier } from "@/lib/services/suppliers";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const suppliers = await listSuppliers(auth.session.restaurantId);
  return apiOk({ data: suppliers });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createSupplierSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const supplier = await createSupplier(auth.session.restaurantId, parsed.data);
    return apiOk({ data: supplier }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
