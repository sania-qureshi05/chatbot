import type { NextRequest, NextResponse } from "next/server";
import type { RoleName } from "@/lib/generated/prisma/enums";
import { apiError } from "@/lib/http";
import { getSessionFromRequest } from "@/lib/auth/session";
import { getActiveUserForSession, type AuthenticatedUser } from "@/lib/services/auth";

export type SessionResult =
  { ok: true; session: AuthenticatedUser } | { ok: false; response: NextResponse };

/** Pure role check, exhaustively unit-testable without touching cookies/JWTs/the DB. */
export function checkRole(role: RoleName, allowedRoles: RoleName[]): boolean {
  return allowedRoles.includes(role);
}

/** Any authenticated session, no role restriction. Re-checks the user against the DB
 * (not just the JWT) so a deactivated account's session stops working immediately. */
export async function requireSession(request: NextRequest): Promise<SessionResult> {
  const payload = await getSessionFromRequest(request);
  if (!payload) {
    return { ok: false, response: apiError("UNAUTHENTICATED", "Not signed in.") };
  }
  const user = await getActiveUserForSession(payload.userId);
  if (!user) {
    return { ok: false, response: apiError("UNAUTHENTICATED", "Not signed in.") };
  }
  return { ok: true, session: user };
}

/** Session + role gate. Every guarded API route resolves the session and calls this
 * before running any business logic — failing the check never leaks data. */
export async function requireRole(
  request: NextRequest,
  allowedRoles: RoleName[],
): Promise<SessionResult> {
  const result = await requireSession(request);
  if (!result.ok) return result;
  if (!checkRole(result.session.role, allowedRoles)) {
    return {
      ok: false,
      response: apiError("FORBIDDEN", "You do not have permission to perform this action."),
    };
  }
  return result;
}
