import type { NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/rbac";
import { clearSessionCookie } from "@/lib/auth/session";
import { apiOk } from "@/lib/http";

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const response = apiOk({ ok: true });
  clearSessionCookie(response);
  return response;
}
