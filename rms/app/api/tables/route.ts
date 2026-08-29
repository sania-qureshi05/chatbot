import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createTableSchema } from "@/lib/validation/tables";
import { listTables, createTable } from "@/lib/services/tables";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "CASHIER", "WAITER"]);
  if (!auth.ok) return auth.response;

  const sectionId = request.nextUrl.searchParams.get("sectionId") ?? undefined;
  const tables = await listTables(auth.session.restaurantId, sectionId);
  return apiOk({ data: tables });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createTableSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const table = await createTable({ restaurantId: auth.session.restaurantId, ...parsed.data });
    return apiOk({ data: table }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
