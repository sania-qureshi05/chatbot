import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/audit-logs/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser } from "@/tests/helpers/fixtures";
import { signSessionToken } from "@/lib/auth/session";

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await testDb.$disconnect();
});

function req(cookie: string) {
  return new NextRequest("http://localhost:3000/api/audit-logs", { headers: { cookie } });
}

describe("audit log", () => {
  it("Owner sees every entry; Manager sees their own REFUND/PRICE_CHANGE but not another user's", async () => {
    const restaurant = await createRestaurant();
    const owner = await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });
    const manager = await createUser({
      restaurantId: restaurant.id,
      email: "manager@demo.rest",
      password: "correct-password",
      role: "MANAGER",
    });

    await testDb.auditLog.create({
      data: { userId: owner.id, action: "REFUND", entityType: "Order", entityId: "o1" },
    });
    await testDb.auditLog.create({
      data: { userId: manager.id, action: "REFUND", entityType: "Order", entityId: "o2" },
    });
    await testDb.auditLog.create({
      data: { userId: owner.id, action: "STOCK_ADJUST", entityType: "Ingredient", entityId: "i1" },
    });

    const ownerToken = await signSessionToken({
      userId: owner.id,
      restaurantId: restaurant.id,
      role: "OWNER",
    });
    const ownerRes = await GET(req(`rms_session=${ownerToken}`));
    const ownerEntries = (await ownerRes.json()).data;
    expect(ownerEntries).toHaveLength(3);

    const managerToken = await signSessionToken({
      userId: manager.id,
      restaurantId: restaurant.id,
      role: "MANAGER",
    });
    const managerRes = await GET(req(`rms_session=${managerToken}`));
    const managerEntries = (await managerRes.json()).data;
    // Sees their own REFUND (o2) and the STOCK_ADJUST, not the Owner's REFUND (o1).
    expect(managerEntries).toHaveLength(2);
    expect(managerEntries.map((e: { entityId: string }) => e.entityId).sort()).toEqual(["i1", "o2"]);
  });

  it("requires authentication", async () => {
    const res = await GET(new NextRequest("http://localhost:3000/api/audit-logs"));
    expect(res.status).toBe(401);
  });
});
