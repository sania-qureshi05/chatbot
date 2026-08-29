import { NextResponse, type NextRequest } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session";

/** Page-level redirect only — a UX convenience, never the security boundary. Every API
 * route re-verifies the session against the DB itself via requireSession/requireRole. */
export async function proxy(request: NextRequest) {
  const session = await getSessionFromRequest(request);
  const isAuthPage = request.nextUrl.pathname === "/login";

  if (!session && !isAuthPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (session && isAuthPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
