import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk } from "@/lib/http";
import { listAuditLog } from "@/lib/services/auditLog";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER"]);
  if (!auth.ok) return auth.response;

  const entries = await listAuditLog({
    restaurantId: auth.session.restaurantId,
    actingUserId: auth.session.id,
    actingUserRole: auth.session.role,
  });
  return apiOk({ data: entries });
}
