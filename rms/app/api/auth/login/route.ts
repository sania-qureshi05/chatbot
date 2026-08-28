import type { NextRequest } from "next/server";
import { loginSchema } from "@/lib/validation/auth";
import { authenticateUser, AuthError } from "@/lib/services/auth";
import { signSessionToken, setSessionCookie } from "@/lib/auth/session";
import { apiError, apiOk, zodFieldErrors } from "@/lib/http";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const user = await authenticateUser(parsed.data.email, parsed.data.password);
    const token = await signSessionToken({
      userId: user.id,
      restaurantId: user.restaurantId,
      role: user.role,
    });
    const response = apiOk({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
    setSessionCookie(response, token);
    return response;
  } catch (err) {
    if (err instanceof AuthError) {
      return apiError(
        err.code === "ROLE_NOT_PERMITTED" ? "FORBIDDEN" : "UNAUTHENTICATED",
        err.message,
      );
    }
    throw err;
  }
}
