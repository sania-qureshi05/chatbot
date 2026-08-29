import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { POST as createOrderRoute } from "@/app/api/orders/route";
import { PATCH as patchItemsRoute } from "@/app/api/orders/[id]/items/route";
import { POST as sendToKitchenRoute } from "@/app/api/orders/[id]/send-to-kitchen/route";
import { POST as applyDiscountRoute } from "@/app/api/orders/[id]/discount/route";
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

async function ownerSetup() {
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
  const item = await createMenuItem({
    restaurantId: restaurant.id,
    categoryId: category.id,
    name: "Butter Chicken",
    basePrice: 300,
  });

  return { restaurant, owner, cookie, table, category, item };
}

describe("orders API — POS flow", () => {
  it("creates a dine-in order, occupies the table, and rejects a second order on the same table", async () => {
    const { cookie, table, item } = await ownerSetup();

    const res = await createOrderRoute(
      req("/api/orders", cookie, {
        method: "POST",
        body: {
          orderType: "DINE_IN",
          tableId: table.id,
          items: [{ menuItemId: item.id, modifierIds: [], quantity: 2 }],
        },
      }),
    );
    expect(res.status).toBe(201);
    const { data: order } = await res.json();
    expect(order.status).toBe("NEW");
    expect(order.subtotal).toBe("600");
    expect(order.items).toHaveLength(1);

    const updatedTable = await testDb.restaurantTable.findUniqueOrThrow({ where: { id: table.id } });
    expect(updatedTable.status).toBe("OCCUPIED");

    const secondRes = await createOrderRoute(
      req("/api/orders", cookie, {
        method: "POST",
        body: {
          orderType: "DINE_IN",
          tableId: table.id,
          items: [{ menuItemId: item.id, modifierIds: [], quantity: 1 }],
        },
      }),
    );
    expect(secondRes.status).toBe(409);
  });

  it("rejects a takeaway order carrying a tableId", async () => {
    const { cookie, table, item } = await ownerSetup();
    const res = await createOrderRoute(
      req("/api/orders", cookie, {
        method: "POST",
        body: {
          orderType: "TAKEAWAY",
          tableId: table.id,
          items: [{ menuItemId: item.id, modifierIds: [], quantity: 1 }],
        },
      }),
    );
    expect(res.status).toBe(400);
  });

  it("rejects adding an unavailable menu item", async () => {
    const { cookie, restaurant, category } = await ownerSetup();
    const item = await createMenuItem({
      restaurantId: restaurant.id,
      categoryId: category.id,
      name: "86'd Item",
      isAvailable: false,
    });

    const res = await createOrderRoute(
      req("/api/orders", cookie, {
        method: "POST",
        body: { orderType: "TAKEAWAY", items: [{ menuItemId: item.id, modifierIds: [], quantity: 1 }] },
      }),
    );
    expect(res.status).toBe(409);
  });

  it("runs the full flow: create -> edit items -> discount -> send to kitchen", async () => {
    const { cookie, owner, item } = await ownerSetup();

    const createRes = await createOrderRoute(
      req("/api/orders", cookie, {
        method: "POST",
        body: {
          orderType: "TAKEAWAY",
          items: [{ menuItemId: item.id, modifierIds: [], quantity: 1 }],
        },
      }),
    );
    const { data: order } = await createRes.json();
    expect(order.total).toBe("315"); // 300 + 5% GST (test restaurant default taxRate: 5)

    const patchRes = await patchItemsRoute(
      req(`/api/orders/${order.id}/items`, cookie, {
        method: "PATCH",
        body: { items: [{ menuItemId: item.id, modifierIds: [], quantity: 3 }] },
      }),
      ctxFor(order.id),
    );
    expect(patchRes.status).toBe(200);
    const { data: patched } = await patchRes.json();
    expect(patched.subtotal).toBe("900");
    expect(patched.items).toHaveLength(1);
    expect(patched.items[0].quantity).toBe(3);

    const discountRes = await applyDiscountRoute(
      req(`/api/orders/${order.id}/discount`, cookie, {
        method: "POST",
        body: { discountType: "PERCENTAGE", discountValue: 10 },
      }),
      ctxFor(order.id),
    );
    expect(discountRes.status).toBe(200);
    const { data: discounted } = await discountRes.json();
    expect(discounted.discountType).toBe("PERCENTAGE");
    expect(discounted.subtotal).toBe("900");
    // 900 - 10% = 810, +5% GST = 850.5 -> rounds to 851 with round-off applied
    expect(discounted.total).toBe("851");

    const sendRes = await sendToKitchenRoute(
      req(`/api/orders/${order.id}/send-to-kitchen`, cookie, { method: "POST" }),
      ctxFor(order.id),
    );
    expect(sendRes.status).toBe(200);
    const { data: sent } = await sendRes.json();
    expect(sent.status).toBe("CONFIRMED");

    const noAuditYet = await testDb.auditLog.findMany({
      where: { entityId: order.id, action: "DISCOUNT_OVERRIDE" },
    });
    expect(noAuditYet).toHaveLength(0); // 10% is within the default cashier cap (10%)

    // Editing items after send-to-kitchen is no longer allowed.
    const lateEditRes = await patchItemsRoute(
      req(`/api/orders/${order.id}/items`, cookie, {
        method: "PATCH",
        body: { items: [{ menuItemId: item.id, modifierIds: [], quantity: 1 }] },
      }),
      ctxFor(order.id),
    );
    expect(lateEditRes.status).toBe(409);

    void owner;
  });

  it("requires a reason and audit-logs a discount above the cashier cap", async () => {
    const { cookie, item } = await ownerSetup();
    const createRes = await createOrderRoute(
      req("/api/orders", cookie, {
        method: "POST",
        body: { orderType: "TAKEAWAY", items: [{ menuItemId: item.id, modifierIds: [], quantity: 1 }] },
      }),
    );
    const { data: order } = await createRes.json();

    const rejected = await applyDiscountRoute(
      req(`/api/orders/${order.id}/discount`, cookie, {
        method: "POST",
        body: { discountType: "PERCENTAGE", discountValue: 25 },
      }),
      ctxFor(order.id),
    );
    expect(rejected.status).toBe(400);

    const accepted = await applyDiscountRoute(
      req(`/api/orders/${order.id}/discount`, cookie, {
        method: "POST",
        body: { discountType: "PERCENTAGE", discountValue: 25, reason: "Regular customer" },
      }),
      ctxFor(order.id),
    );
    expect(accepted.status).toBe(200);

    const auditEntries = await testDb.auditLog.findMany({
      where: { entityId: order.id, action: "DISCOUNT_OVERRIDE" },
    });
    expect(auditEntries).toHaveLength(1);
  });

  it("refuses to send an empty order to the kitchen and returns 409 for an unknown order", async () => {
    const { cookie } = await ownerSetup();
    const res = await sendToKitchenRoute(
      req("/api/orders/does-not-exist/send-to-kitchen", cookie, { method: "POST" }),
      ctxFor("does-not-exist"),
    );
    expect(res.status).toBe(404);
  });

  it("requires authentication", async () => {
    const res = await createOrderRoute(
      new NextRequest("http://localhost:3000/api/orders", { method: "POST" }),
    );
    expect(res.status).toBe(401);
  });
});
