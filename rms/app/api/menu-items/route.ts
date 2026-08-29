import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createItemSchema } from "@/lib/validation/menu";
import { listItems, createItem } from "@/lib/services/menu";

const READ_ROLES = ["OWNER", "MANAGER", "CASHIER", "WAITER", "KITCHEN"] as const;

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, [...READ_ROLES]);
  if (!auth.ok) return auth.response;

  const categoryId = request.nextUrl.searchParams.get("categoryId") ?? undefined;
  const items = await listItems(auth.session.restaurantId, { categoryId });
  return apiOk({ data: items });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createItemSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const item = await createItem(auth.session.restaurantId, parsed.data);
    return apiOk({ data: item }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
