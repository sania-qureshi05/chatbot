import type { NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/rbac";
import { apiOk } from "@/lib/http";

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const { id, name, email, role } = auth.session;
  return apiOk({ user: { id, name, email, role } });
}
