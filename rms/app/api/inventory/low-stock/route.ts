import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk } from "@/lib/http";
import { getLowStockIngredients } from "@/lib/services/inventory";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const ingredients = await getLowStockIngredients(auth.session.restaurantId);
  return apiOk({ data: ingredients });
}
