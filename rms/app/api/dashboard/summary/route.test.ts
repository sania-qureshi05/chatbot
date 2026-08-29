import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/dashboard/summary/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser } from "@/tests/helpers/fixtures";
import { signSessionToken } from "@/lib/auth/session";

function summaryRequest(cookie?: string) {
  return new NextRequest("http://localhost:3000/api/dashboard/summary", {
    headers: cookie ? { cookie } : {},
  });
}

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await testDb.$disconnect();
});

describe("GET /api/dashboard/summary", () => {
  it("returns 401 with no session", async () => {
    const res = await GET(summaryRequest());
    expect(res.status).toBe(401);
  });

  it("returns a stub summary for a signed-in Owner", async () => {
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

    const res = await GET(summaryRequest(`rms_session=${token}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      sales: { revenue: "0.00", orderCount: 0, avgOrderValue: "0.00" },
      tables: { available: 0, occupied: 0, billing: 0, reserved: 0, total: 0 },
      kitchen: { activeOrders: 0 },
      lowStockCount: 0,
    });
  });
});
