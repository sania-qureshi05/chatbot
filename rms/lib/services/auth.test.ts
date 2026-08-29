import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser } from "@/tests/helpers/fixtures";
import {
  authenticateUser,
  requestPasswordReset,
  resetPassword,
  getActiveUserForSession,
} from "@/lib/services/auth";
import type { RoleName } from "@/lib/generated/prisma/enums";

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await testDb.$disconnect();
});

describe("authenticateUser", () => {
  it("succeeds for an active Owner with correct credentials", async () => {
    const restaurant = await createRestaurant();
    await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });

    const result = await authenticateUser("owner@demo.rest", "correct-password");
    expect(result.role).toBe("OWNER");
    expect(result.email).toBe("owner@demo.rest");
  });

  it("succeeds for an active Manager with correct credentials", async () => {
    const restaurant = await createRestaurant();
    await createUser({
      restaurantId: restaurant.id,
      email: "manager@demo.rest",
      password: "correct-password",
      role: "MANAGER",
    });

    const result = await authenticateUser("manager@demo.rest", "correct-password");
    expect(result.role).toBe("MANAGER");
  });

  it("matches email case-insensitively", async () => {
    const restaurant = await createRestaurant();
    await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });

    const result = await authenticateUser("Owner@Demo.Rest", "correct-password");
    expect(result.role).toBe("OWNER");
  });

  it.each(["CASHIER", "WAITER", "KITCHEN"] as RoleName[])(
    "rejects a %s with correct credentials as ROLE_NOT_PERMITTED (403)",
    async (role) => {
      const restaurant = await createRestaurant();
      await createUser({
        restaurantId: restaurant.id,
        email: `${role.toLowerCase()}@demo.rest`,
        password: "correct-password",
        role,
      });

      await expect(
        authenticateUser(`${role.toLowerCase()}@demo.rest`, "correct-password"),
      ).rejects.toMatchObject({ code: "ROLE_NOT_PERMITTED" });
    },
  );

  it("rejects a wrong password as INVALID_CREDENTIALS", async () => {
    const restaurant = await createRestaurant();
    await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });

    await expect(authenticateUser("owner@demo.rest", "wrong-password")).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
  });

  it("rejects an unknown email as INVALID_CREDENTIALS", async () => {
    await expect(authenticateUser("nobody@demo.rest", "whatever-password")).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
  });

  it("rejects a deactivated user as INVALID_CREDENTIALS", async () => {
    const restaurant = await createRestaurant();
    await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
      isActive: false,
    });

    await expect(authenticateUser("owner@demo.rest", "correct-password")).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
  });
});

describe("getActiveUserForSession", () => {
  it("returns null once a user is deactivated, even with a still-valid session id", async () => {
    const restaurant = await createRestaurant();
    const user = await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });

    expect(await getActiveUserForSession(user.id)).not.toBeNull();

    await testDb.user.update({ where: { id: user.id }, data: { isActive: false } });

    expect(await getActiveUserForSession(user.id)).toBeNull();
  });
});

describe("password reset", () => {
  it("issues a token, and the token resets the password and cannot be reused", async () => {
    const restaurant = await createRestaurant();
    await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "old-password",
      role: "OWNER",
    });

    const token = await requestPasswordReset("owner@demo.rest");
    expect(token).not.toBeNull();

    await resetPassword(token as string, "new-password-123");

    await expect(authenticateUser("owner@demo.rest", "old-password")).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
    const result = await authenticateUser("owner@demo.rest", "new-password-123");
    expect(result.email).toBe("owner@demo.rest");

    await expect(resetPassword(token as string, "another-password")).rejects.toMatchObject({
      code: "INVALID_TOKEN",
    });
  });

  it("returns null for an unknown email without creating a token", async () => {
    const token = await requestPasswordReset("nobody@demo.rest");
    expect(token).toBeNull();
  });

  it("rejects an invalid token", async () => {
    await expect(resetPassword("not-a-real-token", "new-password-123")).rejects.toMatchObject({
      code: "INVALID_TOKEN",
    });
  });
});
