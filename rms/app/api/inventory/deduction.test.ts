import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { POST as createOrderRoute } from "@/app/api/orders/route";
import { POST as sendToKitchenRoute } from "@/app/api/orders/[id]/send-to-kitchen/route";
import { PATCH as itemStatusRoute } from "@/app/api/kitchen/order-items/[id]/status/route";
import { POST as serveRoute } from "@/app/api/orders/[id]/serve/route";
import { POST as paymentsRoute } from "@/app/api/orders/[id]/payments/route";
import { PUT as setRecipeRoute } from "@/app/api/menu-items/[id]/recipe/route";
import { GET as lowStockRoute } from "@/app/api/inventory/low-stock/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import {
  createRestaurant,
  createUser,
  createTableSection,
  createTable,
  createMenuCategory,
  createMenuItem,
  createIngredient,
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
  const table = await createTable({ restaurantId: restaurant.id, sectionId: section.id });
  const category = await createMenuCategory(restaurant.id);
  return { restaurant, cookie, table, category };
}

describe("stock deduction on order completion", () => {
  it("deducts item qty x recipe qty across multiple ingredients and logs InventoryTransaction rows", async () => {
    const { restaurant, cookie, table, category } = await ownerSetup();
    const paneer = await createIngredient({ restaurantId: restaurant.id, name: "Paneer", currentStock: 1000 });
    const butter = await createIngredient({ restaurantId: restaurant.id, name: "Butter", currentStock: 1000 });
    const item = await createMenuItem({
      restaurantId: restaurant.id,
      categoryId: category.id,
      name: "Paneer Butter Masala",
      basePrice: 300,
    });
    await setRecipeRoute(
      req(`/api/menu-items/${item.id}/recipe`, cookie, {
        method: "PUT",
        body: {
          lines: [
            { ingredientId: paneer.id, quantity: 150 },
            { ingredientId: butter.id, quantity: 40 },
          ],
        },
      }),
      ctxFor(item.id),
    );

    const createRes = await createOrderRoute(
      req("/api/orders", cookie, {
        method: "POST",
        body: {
          orderType: "DINE_IN",
          tableId: table.id,
          items: [{ menuItemId: item.id, modifierIds: [], quantity: 3 }],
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

    const payRes = await paymentsRoute(
      req(`/api/orders/${order.id}/payments`, cookie, {
        method: "POST",
        body: { method: "CASH", amount: Number(order.total) },
      }),
      ctxFor(order.id),
    );
    expect(payRes.status).toBe(201);
    const { data: paid } = await payRes.json();
    expect(paid.status).toBe("COMPLETED");

    // 3 units sold: Paneer 150*3=450 deducted, Butter 40*3=120 deducted.
    const updatedPaneer = await testDb.ingredient.findUniqueOrThrow({ where: { id: paneer.id } });
    const updatedButter = await testDb.ingredient.findUniqueOrThrow({ where: { id: butter.id } });
    expect(updatedPaneer.currentStock.toString()).toBe("550");
    expect(updatedButter.currentStock.toString()).toBe("880");

    const paneerTxn = await testDb.inventoryTransaction.findFirstOrThrow({
      where: { ingredientId: paneer.id, orderId: order.id },
    });
    expect(paneerTxn.type).toBe("SALE_DEDUCTION");
    expect(paneerTxn.quantity.toString()).toBe("-450");

    const tableAfter = await testDb.restaurantTable.findUniqueOrThrow({ where: { id: table.id } });
    expect(tableAfter.status).toBe("AVAILABLE");
  });

  it("caps deduction at available stock instead of going negative", async () => {
    const { restaurant, cookie, table, category } = await ownerSetup();
    const lime = await createIngredient({ restaurantId: restaurant.id, name: "Lime", currentStock: 3 });
    const item = await createMenuItem({
      restaurantId: restaurant.id,
      categoryId: category.id,
      name: "Fresh Lime Soda",
      basePrice: 90,
    });
    await setRecipeRoute(
      req(`/api/menu-items/${item.id}/recipe`, cookie, {
        method: "PUT",
        body: { lines: [{ ingredientId: lime.id, quantity: 2 }] },
      }),
      ctxFor(item.id),
    );

    const createRes = await createOrderRoute(
      req("/api/orders", cookie, {
        method: "POST",
        body: {
          orderType: "DINE_IN",
          tableId: table.id,
          items: [{ menuItemId: item.id, modifierIds: [], quantity: 5 }], // wants 10 limes, only 3 in stock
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
    const detail = await testDb.order.findUniqueOrThrow({ where: { id: order.id } });

    await paymentsRoute(
      req(`/api/orders/${order.id}/payments`, cookie, {
        method: "POST",
        body: { method: "CASH", amount: Number(detail.total) },
      }),
      ctxFor(order.id),
    );

    const updatedLime = await testDb.ingredient.findUniqueOrThrow({ where: { id: lime.id } });
    expect(updatedLime.currentStock.toString()).toBe("0"); // capped, never negative
  });

  it("low-stock endpoint flags an ingredient under its reorder threshold", async () => {
    const { restaurant, cookie } = await ownerSetup();
    await createIngredient({
      restaurantId: restaurant.id,
      name: "Coke",
      currentStock: 10,
      reorderThreshold: 24,
    });
    await createIngredient({
      restaurantId: restaurant.id,
      name: "Rice",
      currentStock: 5000,
      reorderThreshold: 1000,
    });

    const res = await lowStockRoute(req("/api/inventory/low-stock", cookie));
    const { data } = await res.json();
    expect(data.map((i: { name: string }) => i.name)).toEqual(["Coke"]);
  });
});
