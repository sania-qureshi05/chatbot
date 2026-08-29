import { createHmac } from "node:crypto";
import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { POST as webhookRoute } from "@/app/api/webhooks/[channel]/[restaurantId]/route";
import { POST as createMappingRoute } from "@/app/api/channel-mappings/route";
import { GET as kitchenQueueRoute } from "@/app/api/kitchen/queue/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser, createMenuCategory, createMenuItem } from "@/tests/helpers/fixtures";
import { signSessionToken } from "@/lib/auth/session";

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await testDb.$disconnect();
});

function sign(secret: string, body: string) {
  return createHmac("sha256", secret).update(body).digest("hex");
}

function webhookReq(channel: string, restaurantId: string, body: string, signature?: string) {
  return new NextRequest(`http://localhost:3000/api/webhooks/${channel}/${restaurantId}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(signature !== undefined ? { "x-webhook-signature": signature } : {}),
    },
    body,
  });
}

function ctxFor(channel: string, restaurantId: string) {
  return { params: Promise.resolve({ channel, restaurantId }) };
}

async function setupMappedRestaurant() {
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
  const token = await signSessionToken({
    userId: owner.id,
    restaurantId: restaurant.id,
    role: "OWNER",
  });
  const cookie = `rms_session=${token}`;

  const category = await createMenuCategory(restaurant.id);
  const item = await createMenuItem({
    restaurantId: restaurant.id,
    categoryId: category.id,
    name: "Butter Chicken",
    basePrice: 380,
  });
  await createMappingRoute(
    new NextRequest("http://localhost:3000/api/channel-mappings", {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ menuItemId: item.id, channel: "ZOMATO", externalItemId: "ZM-1" }),
    }),
  );

  return { restaurant, owner, manager, item };
}

describe("aggregator webhook", () => {
  it("rejects a missing or invalid signature", async () => {
    const { restaurant } = await setupMappedRestaurant();
    const body = JSON.stringify({ externalOrderId: "ORD-1", items: [{ externalItemId: "ZM-1", quantity: 1 }] });

    const noSig = await webhookRoute(
      webhookReq("zomato", restaurant.id, body),
      ctxFor("zomato", restaurant.id),
    );
    expect(noSig.status).toBe(401);

    const badSig = await webhookRoute(
      webhookReq("zomato", restaurant.id, body, "not-the-right-signature"),
      ctxFor("zomato", restaurant.id),
    );
    expect(badSig.status).toBe(401);
  });

  it("ingests a valid order, auto-accepting into CONFIRMED by default, and is idempotent on retry", async () => {
    const { restaurant, manager } = await setupMappedRestaurant();
    const body = JSON.stringify({
      externalOrderId: "ORD-42",
      items: [{ externalItemId: "ZM-1", quantity: 2 }],
    });
    const secret = process.env.ZOMATO_WEBHOOK_SECRET!;
    const signature = sign(secret, body);

    const res = await webhookRoute(
      webhookReq("zomato", restaurant.id, body, signature),
      ctxFor("zomato", restaurant.id),
    );
    expect(res.status).toBe(201);
    const { data: order, deduped } = await res.json();
    expect(deduped).toBe(false);
    expect(order.status).toBe("CONFIRMED"); // autoAcceptAggregatorOrders defaults to true
    expect(order.paymentStatus).toBe("PAID");
    expect(order.source).toBe("ZOMATO");
    expect(order.externalOrderId).toBe("ORD-42");
    expect(order.subtotal).toBe("760"); // 2 x 380
    expect(order.createdById).toBe(manager.id);
    expect(order.payments).toHaveLength(1);
    expect(order.payments[0].referenceNo).toBe("ORD-42");

    // Visible on the kitchen queue immediately since it auto-accepted.
    const queueRes = await kitchenQueueRoute(
      new NextRequest("http://localhost:3000/api/kitchen/queue", {
        headers: { cookie: `rms_session=${await signSessionToken({ userId: manager.id, restaurantId: restaurant.id, role: "MANAGER" })}` },
      }),
    );
    const queue = (await queueRes.json()).data;
    expect(queue.map((o: { id: string }) => o.id)).toContain(order.id);

    // Retried delivery (same externalOrderId) must not create a second Order.
    const retryRes = await webhookRoute(
      webhookReq("zomato", restaurant.id, body, signature),
      ctxFor("zomato", restaurant.id),
    );
    expect(retryRes.status).toBe(200);
    const retryBody = await retryRes.json();
    expect(retryBody.deduped).toBe(true);
    expect(retryBody.data.id).toBe(order.id);

    const allOrders = await testDb.order.findMany({ where: { externalOrderId: "ORD-42" } });
    expect(allOrders).toHaveLength(1);
  });

  it("lands in NEW awaiting accept/reject when auto-accept is off", async () => {
    const { restaurant } = await setupMappedRestaurant();
    await testDb.restaurant.update({
      where: { id: restaurant.id },
      data: { autoAcceptAggregatorOrders: false },
    });

    const body = JSON.stringify({ externalOrderId: "ORD-7", items: [{ externalItemId: "ZM-1", quantity: 1 }] });
    const signature = sign(process.env.ZOMATO_WEBHOOK_SECRET!, body);

    const res = await webhookRoute(
      webhookReq("zomato", restaurant.id, body, signature),
      ctxFor("zomato", restaurant.id),
    );
    expect(res.status).toBe(201);
    const { data: order } = await res.json();
    expect(order.status).toBe("NEW");
  });

  it("rejects an order line for an unmapped external item", async () => {
    const { restaurant } = await setupMappedRestaurant();
    const body = JSON.stringify({
      externalOrderId: "ORD-99",
      items: [{ externalItemId: "ZM-NOT-MAPPED", quantity: 1 }],
    });
    const signature = sign(process.env.ZOMATO_WEBHOOK_SECRET!, body);

    const res = await webhookRoute(
      webhookReq("zomato", restaurant.id, body, signature),
      ctxFor("zomato", restaurant.id),
    );
    expect(res.status).toBe(400);
  });

  it("rejects an unknown channel", async () => {
    const { restaurant } = await setupMappedRestaurant();
    const res = await webhookRoute(
      webhookReq("ubereats", restaurant.id, "{}", "sig"),
      ctxFor("ubereats", restaurant.id),
    );
    expect(res.status).toBe(400);
  });
});
