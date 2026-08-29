import type { NextRequest } from "next/server";
import { resetPasswordSchema } from "@/lib/validation/auth";
import { resetPassword, AuthError } from "@/lib/services/auth";
import { apiError, apiOk, zodFieldErrors } from "@/lib/http";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    await resetPassword(parsed.data.token, parsed.data.newPassword);
  } catch (err) {
    if (err instanceof AuthError) {
      return apiError("VALIDATION_ERROR", err.message);
    }
    throw err;
  }

  return apiOk({ message: "Password reset. You can now sign in with your new password." });
}
