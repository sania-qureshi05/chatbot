import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { updateSettingsSchema } from "@/lib/validation/settings";
import { getSettings, updateSettings } from "@/lib/services/settings";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER"]);
  if (!auth.ok) return auth.response;

  const settings = await getSettings(auth.session.restaurantId);
  return apiOk({ data: settings });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const settings = await updateSettings(auth.session.restaurantId, auth.session.id, parsed.data);
    return apiOk({ data: settings });
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
