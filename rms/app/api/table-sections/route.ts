import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createTableSectionSchema } from "@/lib/validation/tables";
import { listTableSections, createTableSection } from "@/lib/services/tables";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "CASHIER", "WAITER"]);
  if (!auth.ok) return auth.response;

  const sections = await listTableSections(auth.session.restaurantId);
  return apiOk({ data: sections });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createTableSectionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const section = await createTableSection(auth.session.restaurantId, parsed.data.name);
    return apiOk({ data: section }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
