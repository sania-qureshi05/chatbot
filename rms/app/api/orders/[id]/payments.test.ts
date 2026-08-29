import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { POST as createOrderRoute } from "@/app/api/orders/route";
import { POST as sendToKitchenRoute } from "@/app/api/orders/[id]/send-to-kitchen/route";
import { PATCH as itemStatusRoute } from "@/app/api/kitchen/order-items/[id]/status/route";
import { POST as serveRoute } from "@/app/api/orders/[id]/serve/route";
import { POST as paymentsRoute } from "@/app/api/orders/[id]/payments/route";
import { POST as refundRoute } from "@/app/api/orders/[id]/refund/route";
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

async function setupServedDineInOrder() {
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
  const item = await createMenuItem({ restaurantId: restaurant.id, categoryId: category.id, basePrice: 300 });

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
  await sendToKitchenRoute(
    req(`/api/orders/${order.id}/send-to-kitchen`, cookie, { method: "POST" }),
    ctxFor(order.id),
  );
  const lineId = order.items[0].id;
  await itemStatusRoute(
    req(`/api/kitchen/order-items/${lineId}/status`, cookie, {
      method: "PATCH",
      body: { status: "PREPARING" },
    }),
    ctxFor(lineId),
  );
  await itemStatusRoute(
    req(`/api/kitchen/order-items/${lineId}/status`, cookie, {
      method: "PATCH",
      body: { status: "READY" },
    }),
    ctxFor(lineId),
  );
  await serveRoute(req(`/api/orders/${order.id}/serve`, cookie, { method: "POST" }), ctxFor(order.id));

  // total = 300 + 5% GST = 315 (test restaurant default taxRate: 5)
  return { cookie, order, table };
}

describe("payments", () => {
  it("serving a dine-in order auto-moves its table straight to Billing, before any payment", async () => {
    const { table } = await setupServedDineInOrder();

    const updatedTable = await testDb.restaurantTable.findUniqueOrThrow({ where: { id: table.id } });
    expect(updatedTable.status).toBe("BILLING");
  });

  it("a partial payment leaves PARTIALLY_PAID and keeps the table occupied/billing", async () => {
    const { cookie, order, table } = await setupServedDineInOrder();

    const res = await paymentsRoute(
      req(`/api/orders/${order.id}/payments`, cookie, {
        method: "POST",
        body: { method: "CASH", amount: 200 },
      }),
      ctxFor(order.id),
    );
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data.paymentStatus).toBe("PARTIALLY_PAID");
    expect(data.status).toBe("SERVED"); // not auto-completed yet

    const updatedTable = await testDb.restaurantTable.findUniqueOrThrow({ where: { id: table.id } });
    expect(updatedTable.status).toBe("BILLING");
  });

  it("rejects an overpayment", async () => {
    const { cookie, order } = await setupServedDineInOrder();
    const res = await paymentsRoute(
      req(`/api/orders/${order.id}/payments`, cookie, {
        method: "POST",
        body: { method: "CASH", amount: 1000 },
      }),
      ctxFor(order.id),
    );
    expect(res.status).toBe(409);
  });

  it("full payment closes the order and frees the table", async () => {
    const { cookie, order, table } = await setupServedDineInOrder();

    const res = await paymentsRoute(
      req(`/api/orders/${order.id}/payments`, cookie, {
        method: "POST",
        body: { method: "UPI", amount: 315 },
      }),
      ctxFor(order.id),
    );
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data.paymentStatus).toBe("PAID");
    expect(data.status).toBe("COMPLETED");

    const updatedTable = await testDb.restaurantTable.findUniqueOrThrow({ where: { id: table.id } });
    expect(updatedTable.status).toBe("AVAILABLE");
  });

  it("full payment via two split installments also closes the order", async () => {
    const { cookie, order } = await setupServedDineInOrder();
    await paymentsRoute(
      req(`/api/orders/${order.id}/payments`, cookie, {
        method: "POST",
        body: { method: "CASH", amount: 150 },
      }),
      ctxFor(order.id),
    );
    const res = await paymentsRoute(
      req(`/api/orders/${order.id}/payments`, cookie, {
        method: "POST",
        body: { method: "CARD", amount: 165 },
      }),
      ctxFor(order.id),
    );
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data.paymentStatus).toBe("PAID");
    expect(data.status).toBe("COMPLETED");
    expect(data.payments).toHaveLength(2);
  });

  it("rejects recording a payment on an already-settled bill", async () => {
    const { cookie, order } = await setupServedDineInOrder();
    await paymentsRoute(
      req(`/api/orders/${order.id}/payments`, cookie, {
        method: "POST",
        body: { method: "CASH", amount: 315 },
      }),
      ctxFor(order.id),
    );
    const res = await paymentsRoute(
      req(`/api/orders/${order.id}/payments`, cookie, {
        method: "POST",
        body: { method: "CASH", amount: 10 },
      }),
      ctxFor(order.id),
    );
    expect(res.status).toBe(409);
  });
});

describe("refund", () => {
  it("refunds a fully paid order, audit-logs it, and rejects refunding an unpaid order", async () => {
    const { cookie, order } = await setupServedDineInOrder();

    const unpaidRefund = await refundRoute(
      req(`/api/orders/${order.id}/refund`, cookie, {
        method: "POST",
        body: { method: "CASH", amount: 100, reason: "test" },
      }),
      ctxFor(order.id),
    );
    expect(unpaidRefund.status).toBe(409);

    await paymentsRoute(
      req(`/api/orders/${order.id}/payments`, cookie, {
        method: "POST",
        body: { method: "CASH", amount: 315 },
      }),
      ctxFor(order.id),
    );

    const res = await refundRoute(
      req(`/api/orders/${order.id}/refund`, cookie, {
        method: "POST",
        body: { method: "CASH", amount: 315, reason: "Customer complaint" },
      }),
      ctxFor(order.id),
    );
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.paymentStatus).toBe("REFUNDED");

    const auditEntries = await testDb.auditLog.findMany({
      where: { entityId: order.id, action: "REFUND" },
    });
    expect(auditEntries).toHaveLength(1);
  });

  it("rejects a refund larger than what was paid", async () => {
    const { cookie, order } = await setupServedDineInOrder();
    await paymentsRoute(
      req(`/api/orders/${order.id}/payments`, cookie, {
        method: "POST",
        body: { method: "CASH", amount: 315 },
      }),
      ctxFor(order.id),
    );
    const res = await refundRoute(
      req(`/api/orders/${order.id}/refund`, cookie, {
        method: "POST",
        body: { method: "CASH", amount: 500, reason: "test" },
      }),
      ctxFor(order.id),
    );
    expect(res.status).toBe(409);
  });
});
