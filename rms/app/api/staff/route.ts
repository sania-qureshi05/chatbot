import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createStaffSchema } from "@/lib/validation/staff";
import { listStaff, createStaffAccount } from "@/lib/services/staff";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const staff = await listStaff(auth.session.restaurantId);
  return apiOk({ data: staff });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createStaffSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const { user, temporaryPassword } = await createStaffAccount({
      restaurantId: auth.session.restaurantId,
      actingUserRole: auth.session.role,
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role,
    });
    return apiOk({ data: { ...user, temporaryPassword } }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
