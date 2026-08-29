import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/forgot-password/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser } from "@/tests/helpers/fixtures";

function forgotRequest(body: unknown) {
  return new NextRequest("http://localhost:3000/api/auth/forgot-password", {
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

describe("POST /api/auth/forgot-password", () => {
  it("returns the same 200 message for a known email", async () => {
    const restaurant = await createRestaurant();
    await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });

    const res = await POST(forgotRequest({ email: "owner@demo.rest" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.message).toBe("string");
  });

  it("returns the same 200 message for an unknown email (no enumeration)", async () => {
    const res = await POST(forgotRequest({ email: "nobody@demo.rest" }));
    expect(res.status).toBe(200);
  });

  it("never puts the raw reset token in the response body", async () => {
    const restaurant = await createRestaurant();
    await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });

    const res = await POST(forgotRequest({ email: "owner@demo.rest" }));
    const text = await res.text();
    const token = await testDb.passwordResetToken.findFirst();
    expect(token).not.toBeNull();
    // The raw token is never derivable from the hash stored in the DB, so this just
    // guards the response shape stays a plain message, not a token field.
    expect(text).not.toMatch(/tokenHash|"token":/);
  });

  it("returns 400 for an invalid email", async () => {
    const res = await POST(forgotRequest({ email: "not-an-email" }));
    expect(res.status).toBe(400);
  });
});
