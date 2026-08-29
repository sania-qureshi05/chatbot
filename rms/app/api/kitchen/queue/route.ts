import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk } from "@/lib/http";
import { getKitchenQueue } from "@/lib/services/kitchen";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "KITCHEN"]);
  if (!auth.ok) return auth.response;

  const queue = await getKitchenQueue(auth.session.restaurantId);
  return apiOk({ data: queue });
}
