import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";
import { writeAuditLog } from "@/lib/services/auditLog";
import { hashPassword } from "@/lib/auth/password";
import type { RoleName } from "@/lib/generated/prisma/enums";

/** Owner can create any role; Manager can only create Cashier/Waiter/Kitchen accounts
 * — cannot create or edit another Owner/Manager, per 03-user-roles.md's "Manager +
 * Staff" note and rms-demo.jsx's own `canCreate`/`toggle` guards. */
const MANAGER_CREATABLE_ROLES: RoleName[] = ["CASHIER", "WAITER", "KITCHEN"];
const ALL_ROLES: RoleName[] = ["OWNER", "MANAGER", "CASHIER", "WAITER", "KITCHEN"];

export function listStaff(restaurantId: string) {
  return prisma.user.findMany({
    where: { restaurantId, deletedAt: null },
    omit: { passwordHash: true },
    orderBy: { name: "asc" },
  });
}

/** No email provider exists in this build (same gap noted for password-reset
 * delivery in M2's decision log), so the generated temporary password is returned
 * directly to the admin who just created the account — unlike a reset token, this is
 * not a security leak: the caller is the person legitimately provisioning the new
 * account, not someone trying to take over an existing one. */
export async function createStaffAccount(params: {
  restaurantId: string;
  actingUserRole: RoleName;
  name: string;
  email: string;
  role: RoleName;
}) {
  const allowedRoles = params.actingUserRole === "OWNER" ? ALL_ROLES : MANAGER_CREATABLE_ROLES;
  if (!allowedRoles.includes(params.role)) {
    throw new ServiceError("FORBIDDEN", "You cannot create an account with this role.");
  }

  const existing = await prisma.user.findFirst({
    where: { email: params.email.trim().toLowerCase(), deletedAt: null },
  });
  if (existing) {
    throw new ServiceError("CONFLICT", "An account with this email already exists.", {
      email: "already in use",
    });
  }

  const temporaryPassword = randomBytes(9).toString("base64url");
  const passwordHash = await hashPassword(temporaryPassword);

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        restaurantId: params.restaurantId,
        name: params.name,
        email: params.email.trim().toLowerCase(),
        passwordHash,
        role: params.role,
      },
      omit: { passwordHash: true },
    });
    await writeAuditLog(tx, {
      userId: user.id,
      action: "STAFF_CREATE",
      entityType: "User",
      entityId: user.id,
      before: null,
      after: { name: user.name, email: user.email, role: user.role },
    });
    return { user, temporaryPassword };
  });
}

export async function setStaffActive(params: {
  restaurantId: string;
  actingUserId: string;
  actingUserRole: RoleName;
  userId: string;
  isActive: boolean;
}) {
  const user = await prisma.user.findFirst({
    where: { id: params.userId, restaurantId: params.restaurantId, deletedAt: null },
  });
  if (!user) throw new ServiceError("NOT_FOUND", "Staff account not found.");

  if (params.actingUserRole === "MANAGER" && (user.role === "OWNER" || user.role === "MANAGER")) {
    throw new ServiceError("FORBIDDEN", "Managers can't change Owner/Manager accounts.");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: user.id },
      data: { isActive: params.isActive },
      omit: { passwordHash: true },
    });
    await writeAuditLog(tx, {
      userId: params.actingUserId,
      action: params.isActive ? "STAFF_ACTIVATE" : "STAFF_DEACTIVATE",
      entityType: "User",
      entityId: user.id,
      before: { isActive: user.isActive },
      after: { isActive: params.isActive },
    });
    return updated;
  });
}
