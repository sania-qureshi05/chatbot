import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createChannelMappingSchema } from "@/lib/validation/channelMapping";
import { listChannelMappings, createChannelMapping } from "@/lib/services/channelMapping";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const mappings = await listChannelMappings(auth.session.restaurantId);
  return apiOk({ data: mappings });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createChannelMappingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const mapping = await createChannelMapping(auth.session.restaurantId, parsed.data);
    return apiOk({ data: mapping }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
