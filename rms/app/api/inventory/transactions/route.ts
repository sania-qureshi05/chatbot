import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk } from "@/lib/http";
import { listInventoryTransactions } from "@/lib/services/inventory";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const ingredientId = request.nextUrl.searchParams.get("ingredientId") ?? undefined;
  const typeParam = request.nextUrl.searchParams.get("type");
  const type =
    typeParam && ["PURCHASE_IN", "SALE_DEDUCTION", "MANUAL_ADJUSTMENT", "WASTAGE"].includes(typeParam)
      ? (typeParam as "PURCHASE_IN" | "SALE_DEDUCTION" | "MANUAL_ADJUSTMENT" | "WASTAGE")
      : undefined;

  const transactions = await listInventoryTransactions(auth.session.restaurantId, {
    ingredientId,
    type,
  });
  return apiOk({ data: transactions });
}
