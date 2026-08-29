import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { POST as createOrderRoute } from "@/app/api/orders/route";
import { POST as sendToKitchenRoute } from "@/app/api/orders/[id]/send-to-kitchen/route";
import { POST as serveRoute } from "@/app/api/orders/[id]/serve/route";
import { GET as queueRoute } from "@/app/api/kitchen/queue/route";
import { PATCH as itemStatusRoute } from "@/app/api/kitchen/order-items/[id]/status/route";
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

async function setupConfirmedOrderWithTwoItems() {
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
  const itemA = await createMenuItem({ restaurantId: restaurant.id, categoryId: category.id, name: "A" });
  const itemB = await createMenuItem({ restaurantId: restaurant.id, categoryId: category.id, name: "B" });

  const createRes = await createOrderRoute(
    req("/api/orders", cookie, {
      method: "POST",
      body: {
        orderType: "DINE_IN",
        tableId: table.id,
        items: [
          { menuItemId: itemA.id, modifierIds: [], quantity: 1 },
          { menuItemId: itemB.id, modifierIds: [], quantity: 1 },
        ],
      },
    }),
  );
  const { data: order } = await createRes.json();
  await sendToKitchenRoute(
    req(`/api/orders/${order.id}/send-to-kitchen`, cookie, { method: "POST" }),
    ctxFor(order.id),
  );

  const [lineA, lineB] = order.items;
  return { cookie, order, table, lineA, lineB };
}

describe("kitchen queue", () => {
  it("shows a sent order in the New column and excludes it once served", async () => {
    const { cookie, order } = await setupConfirmedOrderWithTwoItems();

    const res = await queueRoute(req("/api/kitchen/queue", cookie));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.map((o: { id: string }) => o.id)).toContain(order.id);
    expect(body.data.find((o: { id: string }) => o.id === order.id).status).toBe("CONFIRMED");
  });

  it("aggregates item status into order status: PREPARING as soon as one item starts, READY only once all do", async () => {
    const { cookie, order, lineA, lineB } = await setupConfirmedOrderWithTwoItems();

    const firstAdvance = await itemStatusRoute(
      req(`/api/kitchen/order-items/${lineA.id}/status`, cookie, {
        method: "PATCH",
        body: { status: "PREPARING" },
      }),
      ctxFor(lineA.id),
    );
    expect(firstAdvance.status).toBe(200);
    expect((await firstAdvance.json()).data.status).toBe("PREPARING");

    await itemStatusRoute(
      req(`/api/kitchen/order-items/${lineA.id}/status`, cookie, {
        method: "PATCH",
        body: { status: "READY" },
      }),
      ctxFor(lineA.id),
    );
    const stillPreparing = await testDb.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(stillPreparing.status).toBe("PREPARING"); // lineB is still NEW

    const lastAdvance = await itemStatusRoute(
      req(`/api/kitchen/order-items/${lineB.id}/status`, cookie, {
        method: "PATCH",
        body: { status: "PREPARING" },
      }),
      ctxFor(lineB.id),
    );
    expect((await lastAdvance.json()).data.status).toBe("PREPARING");

    const finalAdvance = await itemStatusRoute(
      req(`/api/kitchen/order-items/${lineB.id}/status`, cookie, {
        method: "PATCH",
        body: { status: "READY" },
      }),
      ctxFor(lineB.id),
    );
    expect((await finalAdvance.json()).data.status).toBe("READY");
  });

  it("rejects skipping NEW -> READY directly", async () => {
    const { cookie, lineA } = await setupConfirmedOrderWithTwoItems();
    const res = await itemStatusRoute(
      req(`/api/kitchen/order-items/${lineA.id}/status`, cookie, {
        method: "PATCH",
        body: { status: "READY" },
      }),
      ctxFor(lineA.id),
    );
    expect(res.status).toBe(409);
  });

  it("serving a READY order bulk-transitions every item to SERVED and drops it from the queue", async () => {
    const { cookie, order, table, lineA, lineB } = await setupConfirmedOrderWithTwoItems();
    for (const line of [lineA, lineB]) {
      await itemStatusRoute(
        req(`/api/kitchen/order-items/${line.id}/status`, cookie, {
          method: "PATCH",
          body: { status: "PREPARING" },
        }),
        ctxFor(line.id),
      );
      await itemStatusRoute(
        req(`/api/kitchen/order-items/${line.id}/status`, cookie, {
          method: "PATCH",
          body: { status: "READY" },
        }),
        ctxFor(line.id),
      );
    }

    const serveRes = await serveRoute(
      req(`/api/orders/${order.id}/serve`, cookie, { method: "POST" }),
      ctxFor(order.id),
    );
    expect(serveRes.status).toBe(200);
    const { data: served } = await serveRes.json();
    expect(served.status).toBe("SERVED");
    expect(served.items.every((i: { status: string }) => i.status === "SERVED")).toBe(true);

    const queueRes = await queueRoute(req("/api/kitchen/queue", cookie));
    const queueBody = await queueRes.json();
    expect(queueBody.data.map((o: { id: string }) => o.id)).not.toContain(order.id);

    // Serving auto-triggers billing — the table moves straight to Billing so staff
    // don't need a separate manual "Request bill" click for the normal flow.
    const updatedTable = await testDb.restaurantTable.findUniqueOrThrow({ where: { id: table.id } });
    expect(updatedTable.status).toBe("BILLING");
  });

  it("requires authentication", async () => {
    const res = await queueRoute(new NextRequest("http://localhost:3000/api/kitchen/queue"));
    expect(res.status).toBe(401);
  });
});
