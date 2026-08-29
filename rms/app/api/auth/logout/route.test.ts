import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/logout/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser } from "@/tests/helpers/fixtures";
import { signSessionToken } from "@/lib/auth/session";

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await testDb.$disconnect();
});

describe("POST /api/auth/logout", () => {
  it("returns 401 with no session", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/logout", { method: "POST" });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("clears the session cookie for a valid session", async () => {
    const restaurant = await createRestaurant();
    const user = await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });
    const token = await signSessionToken({
      userId: user.id,
      restaurantId: restaurant.id,
      role: "OWNER",
    });

    const req = new NextRequest("http://localhost:3000/api/auth/logout", {
      method: "POST",
      headers: { cookie: `rms_session=${token}` },
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(res.cookies.get("rms_session")?.value).toBe("");
  });
});
