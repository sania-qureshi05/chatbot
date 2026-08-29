import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createIngredientSchema } from "@/lib/validation/inventory";
import { listIngredients, createIngredient } from "@/lib/services/inventory";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const ingredients = await listIngredients(auth.session.restaurantId);
  return apiOk({ data: ingredients });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createIngredientSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const ingredient = await createIngredient(auth.session.restaurantId, parsed.data);
    return apiOk({ data: ingredient }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
