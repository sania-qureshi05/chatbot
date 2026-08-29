import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/login/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser } from "@/tests/helpers/fixtures";
import type { RoleName } from "@/lib/generated/prisma/enums";

function loginRequest(body: unknown) {
  return new NextRequest("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await testDb.$disconnect();
});

describe("POST /api/auth/login", () => {
  it("returns 200 and sets a session cookie for a valid Owner login", async () => {
    const restaurant = await createRestaurant();
    await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });

    const res = await POST(
      loginRequest({ email: "owner@demo.rest", password: "correct-password" }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user).toMatchObject({ email: "owner@demo.rest", role: "OWNER" });
    expect(res.cookies.get("rms_session")?.value).toBeTruthy();
  });

  it("returns 200 and sets a session cookie for a valid Manager login", async () => {
    const restaurant = await createRestaurant();
    await createUser({
      restaurantId: restaurant.id,
      email: "manager@demo.rest",
      password: "correct-password",
      role: "MANAGER",
    });

    const res = await POST(
      loginRequest({ email: "manager@demo.rest", password: "correct-password" }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user).toMatchObject({ email: "manager@demo.rest", role: "MANAGER" });
    expect(res.cookies.get("rms_session")?.value).toBeTruthy();
  });

  it.each(["CASHIER", "WAITER", "KITCHEN"] as RoleName[])(
    "returns 403 for a %s with correct credentials",
    async (role) => {
      const restaurant = await createRestaurant();
      await createUser({
        restaurantId: restaurant.id,
        email: `${role.toLowerCase()}@demo.rest`,
        password: "correct-password",
        role,
      });

      const res = await POST(
        loginRequest({ email: `${role.toLowerCase()}@demo.rest`, password: "correct-password" }),
      );
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error.code).toBe("FORBIDDEN");
    },
  );

  it("returns 401 for a wrong password", async () => {
    const restaurant = await createRestaurant();
    await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });

    const res = await POST(loginRequest({ email: "owner@demo.rest", password: "wrong" }));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("UNAUTHENTICATED");
  });

  it("returns 400 with field errors for a malformed request", async () => {
    const res = await POST(loginRequest({ email: "not-an-email", password: "" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields).toHaveProperty("email");
    expect(body.error.fields).toHaveProperty("password");
  });
});
