import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/auth/me/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser } from "@/tests/helpers/fixtures";
import { signSessionToken } from "@/lib/auth/session";

function meRequest(cookie?: string) {
  return new NextRequest("http://localhost:3000/api/auth/me", {
    headers: cookie ? { cookie } : {},
  });
}

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await testDb.$disconnect();
});

describe("GET /api/auth/me", () => {
  it("returns 401 with no session cookie", async () => {
    const res = await GET(meRequest());
    expect(res.status).toBe(401);
  });

  it("returns 401 for a garbage session cookie", async () => {
    const res = await GET(meRequest("rms_session=not-a-real-token"));
    expect(res.status).toBe(401);
  });

  it("returns the current user for a valid session", async () => {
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

    const res = await GET(meRequest(`rms_session=${token}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user).toMatchObject({ id: user.id, email: "owner@demo.rest", role: "OWNER" });
  });

  it("returns 401 once the session's user has been deactivated", async () => {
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
    await testDb.user.update({ where: { id: user.id }, data: { isActive: false } });

    const res = await GET(meRequest(`rms_session=${token}`));
    expect(res.status).toBe(401);
  });
});
