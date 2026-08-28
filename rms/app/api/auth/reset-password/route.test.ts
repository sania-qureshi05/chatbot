import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/reset-password/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser } from "@/tests/helpers/fixtures";
import { requestPasswordReset, authenticateUser } from "@/lib/services/auth";

function resetRequest(body: unknown) {
  return new NextRequest("http://localhost:3000/api/auth/reset-password", {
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

describe("POST /api/auth/reset-password", () => {
  it("resets the password with a valid token and signs in with the new one", async () => {
    const restaurant = await createRestaurant();
    await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "old-password",
      role: "OWNER",
    });
    const token = (await requestPasswordReset("owner@demo.rest")) as string;

    const res = await POST(resetRequest({ token, newPassword: "brand-new-password" }));
    expect(res.status).toBe(200);

    const user = await authenticateUser("owner@demo.rest", "brand-new-password");
    expect(user.email).toBe("owner@demo.rest");
  });

  it("returns 400 for an invalid token", async () => {
    const res = await POST(resetRequest({ token: "garbage", newPassword: "brand-new-password" }));
    expect(res.status).toBe(400);
  });

  it("returns 400 for a too-short new password", async () => {
    const res = await POST(resetRequest({ token: "garbage", newPassword: "short" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.fields).toHaveProperty("newPassword");
  });
});
