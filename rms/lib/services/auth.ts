import { randomBytes, createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import type { RoleName } from "@/lib/generated/prisma/enums";

/** Roles allowed to sign in at all in this build. Cashier/Waiter/Kitchen stay in the
 * RoleName enum and the RBAC middleware so they can be enabled later, but login is
 * rejected for them at this boundary, not by removing them from the schema. */
export const ALLOWED_LOGIN_ROLES: RoleName[] = ["OWNER", "MANAGER"];

export class AuthError extends Error {
  constructor(
    public code: "INVALID_CREDENTIALS" | "ROLE_NOT_PERMITTED" | "INVALID_TOKEN",
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export type AuthenticatedUser = {
  id: string;
  name: string;
  email: string;
  role: RoleName;
  restaurantId: string;
};

export async function authenticateUser(
  email: string,
  password: string,
): Promise<AuthenticatedUser> {
  const user = await prisma.user.findFirst({
    where: { email: email.trim().toLowerCase(), deletedAt: null },
  });
  if (!user || !user.isActive) {
    throw new AuthError("INVALID_CREDENTIALS", "Invalid email or password.");
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    throw new AuthError("INVALID_CREDENTIALS", "Invalid email or password.");
  }

  if (!ALLOWED_LOGIN_ROLES.includes(user.role)) {
    throw new AuthError(
      "ROLE_NOT_PERMITTED",
      "This build is scoped to Owner and Manager accounts only.",
    );
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email as string,
    role: user.role,
    restaurantId: user.restaurantId,
  };
}

/** Re-checks a session's user against the DB on every request (rather than trusting
 * the JWT claims alone) so a deactivated/deleted account's existing session stops
 * working immediately instead of staying valid until it expires. */
export async function getActiveUserForSession(userId: string): Promise<AuthenticatedUser | null> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt || !user.isActive) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email as string,
    role: user.role,
    restaurantId: user.restaurantId,
  };
}

const RESET_TOKEN_TTL_MS = 1000 * 60 * 30; // 30 minutes

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Issues a reset token for the given email if an active account exists, returning the
 * raw token. There is no email provider configured yet (see 14-project-decisions.md), so
 * the API route that calls this never puts the raw token in its HTTP response — delivery
 * is a follow-up once a provider is chosen. Silently returns null for unknown/inactive
 * emails so the endpoint can't be used to enumerate accounts. */
export async function requestPasswordReset(email: string): Promise<string | null> {
  const user = await prisma.user.findFirst({
    where: { email: email.trim().toLowerCase(), deletedAt: null, isActive: true },
  });
  if (!user) return null;

  const rawToken = randomBytes(32).toString("hex");
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    },
  });
  return rawToken;
}

export async function resetPassword(rawToken: string, newPassword: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new AuthError("INVALID_TOKEN", "This reset link is invalid or has expired.");
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
  ]);
}
