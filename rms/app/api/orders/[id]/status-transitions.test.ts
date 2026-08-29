import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { POST as createOrderRoute } from "@/app/api/orders/route";
import { POST as sendToKitchenRoute } from "@/app/api/orders/[id]/send-to-kitchen/route";
import { POST as cancelRoute } from "@/app/api/orders/[id]/cancel/route";
import { POST as holdRoute } from "@/app/api/orders/[id]/hold/route";
import { POST as resumeRoute } from "@/app/api/orders/[id]/resume/route";
import { GET as getOrderRoute } from "@/app/api/orders/[id]/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import {
  createRestaurant,
  createUser,
  createTableSection,
  createTable,
  createMenuCategory,
  createMenuItem,
} from "@/tests/helpers/fixtures";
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

function ctxFor(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function ownerSetupWithDineInOrder() {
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

  const section = await createTableSection(restaurant.id);
  const table = await createTable({ restaurantId: restaurant.id, sectionId: section.id, name: "T1" });
  const category = await createMenuCategory(restaurant.id);
  const item = await createMenuItem({ restaurantId: restaurant.id, categoryId: category.id });

  const createRes = await createOrderRoute(
    req("/api/orders", cookie, {
      method: "POST",
      body: {
        orderType: "DINE_IN",
        tableId: table.id,
        items: [{ menuItemId: item.id, modifierIds: [], quantity: 1 }],
      },
    }),
  );
  const { data: order } = await createRes.json();

  return { restaurant, owner, cookie, table, order };
}

describe("order cancel", () => {
  it("cancels a NEW order, requires a reason, and frees the table", async () => {
    const { cookie, table, order } = await ownerSetupWithDineInOrder();

    const noReasonRes = await cancelRoute(
      req(`/api/orders/${order.id}/cancel`, cookie, { method: "POST", body: {} }),
      ctxFor(order.id),
    );
    expect(noReasonRes.status).toBe(400);

    const res = await cancelRoute(
      req(`/api/orders/${order.id}/cancel`, cookie, {
        method: "POST",
        body: { reason: "Guest left" },
      }),
      ctxFor(order.id),
    );
    expect(res.status).toBe(200);
    const { data: cancelled } = await res.json();
    expect(cancelled.status).toBe("CANCELLED");

    const updatedTable = await testDb.restaurantTable.findUniqueOrThrow({ where: { id: table.id } });
    expect(updatedTable.status).toBe("AVAILABLE");

    const auditEntries = await testDb.auditLog.findMany({
      where: { entityId: order.id, action: "ORDER_CANCEL" },
    });
    expect(auditEntries).toHaveLength(1);
  });

  it("rejects cancelling a READY order (matches the transition graph, not the demo's UI affordance)", async () => {
    const { cookie, order } = await ownerSetupWithDineInOrder();
    await testDb.order.update({ where: { id: order.id }, data: { status: "READY" } });

    const res = await cancelRoute(
      req(`/api/orders/${order.id}/cancel`, cookie, { method: "POST", body: { reason: "test" } }),
      ctxFor(order.id),
    );
    expect(res.status).toBe(409);
  });

  it("rejects cancelling an already-completed order", async () => {
    const { cookie, order } = await ownerSetupWithDineInOrder();
    await testDb.order.update({ where: { id: order.id }, data: { status: "COMPLETED" } });

    const res = await cancelRoute(
      req(`/api/orders/${order.id}/cancel`, cookie, { method: "POST", body: { reason: "test" } }),
      ctxFor(order.id),
    );
    expect(res.status).toBe(409);
  });
});

describe("order hold and resume", () => {
  it("holds a CONFIRMED order (audit-logged) and resumes it back to CONFIRMED", async () => {
    const { cookie, order } = await ownerSetupWithDineInOrder();
    await sendToKitchenRoute(
      req(`/api/orders/${order.id}/send-to-kitchen`, cookie, { method: "POST" }),
      ctxFor(order.id),
    );

    const noReasonRes = await holdRoute(
      req(`/api/orders/${order.id}/hold`, cookie, { method: "POST", body: {} }),
      ctxFor(order.id),
    );
    expect(noReasonRes.status).toBe(400);

    const holdRes = await holdRoute(
      req(`/api/orders/${order.id}/hold`, cookie, {
        method: "POST",
        body: { reason: "Waiting on a guest to arrive" },
      }),
      ctxFor(order.id),
    );
    expect(holdRes.status).toBe(200);
    expect((await holdRes.json()).data.status).toBe("HELD");

    const auditEntries = await testDb.auditLog.findMany({
      where: { entityId: order.id, action: "ORDER_HOLD" },
    });
    expect(auditEntries).toHaveLength(1);

    const resumeRes = await resumeRoute(
      req(`/api/orders/${order.id}/resume`, cookie, { method: "POST" }),
      ctxFor(order.id),
    );
    expect(resumeRes.status).toBe(200);
    expect((await resumeRes.json()).data.status).toBe("CONFIRMED");
  });

  it("rejects holding a NEW (not-yet-sent) order", async () => {
    const { cookie, order } = await ownerSetupWithDineInOrder();
    const res = await holdRoute(
      req(`/api/orders/${order.id}/hold`, cookie, { method: "POST", body: { reason: "test" } }),
      ctxFor(order.id),
    );
    expect(res.status).toBe(409);
  });

  it("rejects resuming an order that isn't HELD", async () => {
    const { cookie, order } = await ownerSetupWithDineInOrder();
    const res = await resumeRoute(
      req(`/api/orders/${order.id}/resume`, cookie, { method: "POST" }),
      ctxFor(order.id),
    );
    expect(res.status).toBe(409);
  });
});

describe("order detail", () => {
  it("fetches a single order with its items", async () => {
    const { cookie, order } = await ownerSetupWithDineInOrder();
    const res = await getOrderRoute(req(`/api/orders/${order.id}`, cookie), ctxFor(order.id));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(order.id);
    expect(body.data.items).toHaveLength(1);
  });

  it("returns 404 for an order in a different restaurant", async () => {
    const { cookie } = await ownerSetupWithDineInOrder();
    const otherRestaurant = await createRestaurant({ name: "Other" });
    const otherOwner = await createUser({
      restaurantId: otherRestaurant.id,
      email: "other-owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });
    const otherOrder = await testDb.order.create({
      data: {
        restaurantId: otherRestaurant.id,
        createdById: otherOwner.id,
        orderType: "TAKEAWAY",
      },
    });

    const res = await getOrderRoute(req(`/api/orders/${otherOrder.id}`, cookie), ctxFor(otherOrder.id));
    expect(res.status).toBe(404);
  });
});
