import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk } from "@/lib/http";
import { reportRangeQuerySchema } from "@/lib/validation/reports";
import { rangeFromDays, getMenuPerformanceReport } from "@/lib/services/reports";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const parsed = reportRangeQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  const range = rangeFromDays(parsed.success ? parsed.data.days : 7);

  const report = await getMenuPerformanceReport(auth.session.restaurantId, range);
  return apiOk({ data: report });
}
