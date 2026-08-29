import { describe, it, expect } from "vitest";
import { checkRole } from "@/lib/auth/rbac";
import type { RoleName } from "@/lib/generated/prisma/enums";

const ALL_ROLES: RoleName[] = ["OWNER", "MANAGER", "CASHIER", "WAITER", "KITCHEN"];

describe("checkRole", () => {
  it.each([
    { allowed: ["OWNER"] as RoleName[], permitted: ["OWNER"] }, // Settings
    { allowed: ["OWNER", "MANAGER"] as RoleName[], permitted: ["OWNER", "MANAGER"] }, // Menu edit
    {
      allowed: ["OWNER", "MANAGER", "CASHIER", "WAITER"] as RoleName[],
      permitted: ["OWNER", "MANAGER", "CASHIER", "WAITER"],
    }, // POS create order
    {
      allowed: ["OWNER", "MANAGER", "KITCHEN"] as RoleName[],
      permitted: ["OWNER", "MANAGER", "KITCHEN"],
    }, // Kitchen Display
  ])("allows exactly $permitted for allowedRoles=$allowed", ({ allowed, permitted }) => {
    for (const role of ALL_ROLES) {
      expect(checkRole(role, allowed)).toBe(permitted.includes(role));
    }
  });

  it("denies every role when allowedRoles is empty", () => {
    for (const role of ALL_ROLES) {
      expect(checkRole(role, [])).toBe(false);
    }
  });
});
