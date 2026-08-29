import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { getActiveUserForSession, type AuthenticatedUser } from "@/lib/services/auth";

/** Server Component equivalent of requireSession/requireRole (lib/auth/rbac.ts), which
 * are NextRequest-based so Route Handlers stay unit-testable by direct invocation.
 * Server Components have no request object to pass around, only next/headers — real
 * request scope during actual rendering, but not something a hand-built NextRequest
 * can stand in for in a test, so this path is exercised via Playwright (Milestone 19)
 * rather than Vitest. */
export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload) return null;
  return getActiveUserForSession(payload.userId);
}

/** For the top of any page under app/(app) — redirects to /login if there's no valid
 * session. This is defense-in-depth, not the only guard: proxy.ts already redirects
 * unauthenticated page visits, but per 04-system-architecture.md that's a UX
 * convenience, never a substitute for each surface checking for itself. */
export async function requireCurrentUser(): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
