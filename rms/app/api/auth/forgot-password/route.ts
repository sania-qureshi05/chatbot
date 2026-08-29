import type { NextRequest } from "next/server";
import { forgotPasswordSchema } from "@/lib/validation/auth";
import { requestPasswordReset } from "@/lib/services/auth";
import { apiError, apiOk, zodFieldErrors } from "@/lib/http";

/** Always responds 200 with a generic message, whether or not the email exists, so
 * this endpoint can't be used to enumerate accounts. The raw reset token is never put
 * in the response — see 14-project-decisions.md on the deferred email provider. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  await requestPasswordReset(parsed.data.email);

  return apiOk({
    message: "If an account with that email exists, a password reset link has been sent.",
  });
}
