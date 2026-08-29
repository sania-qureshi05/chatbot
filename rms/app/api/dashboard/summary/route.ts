import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk } from "@/lib/http";
import { getDashboardSummary } from "@/lib/services/dashboard";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const daysParam = request.nextUrl.searchParams.get("days");
  const days = daysParam && [1, 7, 14].includes(Number(daysParam)) ? Number(daysParam) : 7;

  return apiOk(await getDashboardSummary(auth.session.restaurantId, days));
}
