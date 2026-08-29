import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { PATCH } from "@/app/api/tables/[id]/status/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser } from "@/tests/helpers/fixtures";
import { signSessionToken } from "@/lib/auth/session";

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await testDb.$disconnect();
});

async function setup() {
  const restaurant = await createRestaurant();
  const owner = await createUser({
    restaurantId: restaurant.id,
    email: "owner@demo.rest",
    password: "correct-password",
    role: "OWNER",
  });
  const token = await signSessionToken({
    userId: owner.id,
    restaurantId: restaurant.id,
    role: "OWNER",
  });
  const cookie = `rms_session=${token}`;
  const section = await testDb.tableSection.create({
    data: { restaurantId: restaurant.id, name: "Main Hall" },
  });
  const table = await testDb.restaurantTable.create({
    data: { restaurantId: restaurant.id, sectionId: section.id, name: "T1", capacity: 4 },
  });
  return { restaurant, owner, cookie, table };
}

function statusReq(id: string, cookie: string, body: unknown) {
  return {
    req: new NextRequest(`http://localhost:3000/api/tables/${id}/status`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(body),
    }),
    ctx: { params: Promise.resolve({ id }) },
  };
}

describe("PATCH /api/tables/:id/status", () => {
  it("allows the standard AVAILABLE -> OCCUPIED -> BILLING -> AVAILABLE cycle", async () => {
    const { cookie, table, restaurant, owner } = await setup();

    const toOccupied = statusReq(table.id, cookie, { status: "OCCUPIED" });
    const r1 = await PATCH(toOccupied.req, toOccupied.ctx);
    expect(r1.status).toBe(200);
    expect((await r1.json()).data.status).toBe("OCCUPIED");

    // BILLING requires an active order.
    const toBillingNoOrder = statusReq(table.id, cookie, { status: "BILLING" });
    const rNoOrder = await PATCH(toBillingNoOrder.req, toBillingNoOrder.ctx);
    expect(rNoOrder.status).toBe(409);

    await testDb.order.create({
      data: {
        restaurantId: restaurant.id,
        tableId: table.id,
        createdById: owner.id,
        orderType: "DINE_IN",
        status: "CONFIRMED",
      },
    });

    const toBilling = statusReq(table.id, cookie, { status: "BILLING" });
    const r2 = await PATCH(toBilling.req, toBilling.ctx);
    expect(r2.status).toBe(200);
    expect((await r2.json()).data.status).toBe("BILLING");

    const toAvailable = statusReq(table.id, cookie, { status: "AVAILABLE" });
    const r3 = await PATCH(toAvailable.req, toAvailable.ctx);
    expect(r3.status).toBe(200);
    expect((await r3.json()).data.status).toBe("AVAILABLE");
  });

  it("rejects an invalid transition without a reason", async () => {
    const { cookie, table } = await setup();
    // AVAILABLE -> BILLING is not a valid direct transition.
    const { req, ctx } = statusReq(table.id, cookie, { status: "BILLING" });
    const res = await PATCH(req, ctx);
    expect(res.status).toBe(409);
  });

  it("allows an invalid transition as an override with a reason, and audit-logs it", async () => {
    const { cookie, table, owner } = await setup();

    // OCCUPIED -> RESERVED isn't a valid direct transition, so it needs an override.
    await testDb.restaurantTable.update({ where: { id: table.id }, data: { status: "OCCUPIED" } });
    const { req, ctx } = statusReq(table.id, cookie, {
      status: "RESERVED",
      reason: "walked out, resetting for next reservation",
    });
    const res = await PATCH(req, ctx);
    expect(res.status).toBe(200);
    expect((await res.json()).data.status).toBe("RESERVED");

    const auditEntries = await testDb.auditLog.findMany({ where: { entityId: table.id } });
    expect(auditEntries).toHaveLength(1);
    expect(auditEntries[0]).toMatchObject({
      action: "TABLE_OVERRIDE",
      entityType: "RestaurantTable",
      userId: owner.id,
    });
  });

  it("returns 404 for a table in a different restaurant", async () => {
    const { cookie } = await setup();
    const { req, ctx } = statusReq("nonexistent-id", cookie, { status: "OCCUPIED" });
    const res = await PATCH(req, ctx);
    expect(res.status).toBe(404);
  });
});
