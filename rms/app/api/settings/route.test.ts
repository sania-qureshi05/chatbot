import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET, PATCH } from "@/app/api/settings/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser } from "@/tests/helpers/fixtures";
import { signSessionToken } from "@/lib/auth/session";

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await testDb.$disconnect();
});

function req(url: string, cookie: string, init?: { method?: string; body?: unknown }) {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: init?.method,
    headers: { "content-type": "application/json", cookie },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
}

async function setup(role: "OWNER" | "MANAGER") {
  const restaurant = await createRestaurant();
  const user = await createUser({
    restaurantId: restaurant.id,
    email: `${role.toLowerCase()}@demo.rest`,
    password: "correct-password",
    role,
  });
  const token = await signSessionToken({ userId: user.id, restaurantId: restaurant.id, role });
  return { restaurant, user, cookie: `rms_session=${token}` };
}

describe("settings API", () => {
  it("Owner can view and update settings, audit-logged", async () => {
    const { restaurant, cookie } = await setup("OWNER");

    const getRes = await GET(req("/api/settings", cookie));
    expect(getRes.status).toBe(200);
    expect((await getRes.json()).data.id).toBe(restaurant.id);

    const patchRes = await PATCH(
      req("/api/settings", cookie, {
        method: "PATCH",
        body: { taxRate: 8, serviceChargeRate: 5, autoAcceptAggregatorOrders: false },
      }),
    );
    expect(patchRes.status).toBe(200);
    const { data } = await patchRes.json();
    expect(data.taxRate).toBe("8");
    expect(data.serviceChargeRate).toBe("5");
    expect(data.autoAcceptAggregatorOrders).toBe(false);

    const auditEntries = await testDb.auditLog.findMany({
      where: { entityId: restaurant.id, action: "SETTINGS_CHANGE" },
    });
    expect(auditEntries).toHaveLength(1);
  });

  it("Manager cannot access settings", async () => {
    const { cookie } = await setup("MANAGER");
    const res = await GET(req("/api/settings", cookie));
    expect(res.status).toBe(403);
  });
});
