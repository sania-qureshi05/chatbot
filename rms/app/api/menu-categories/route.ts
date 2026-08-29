import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createCategorySchema } from "@/lib/validation/menu";
import { listCategories, createCategory } from "@/lib/services/menu";

const READ_ROLES = ["OWNER", "MANAGER", "CASHIER", "WAITER", "KITCHEN"] as const;

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, [...READ_ROLES]);
  if (!auth.ok) return auth.response;

  const categories = await listCategories(auth.session.restaurantId);
  return apiOk({ data: categories });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const category = await createCategory(auth.session.restaurantId, parsed.data);
    return apiOk({ data: category }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
