import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET as salesRoute } from "@/app/api/reports/sales/route";
import { GET as menuRoute } from "@/app/api/reports/menu-performance/route";
import { GET as inventoryRoute } from "@/app/api/reports/inventory/route";
import { GET as pnlRoute } from "@/app/api/reports/pnl/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import {
  createRestaurant,
  createUser,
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

function req(url: string, cookie: string) {
  return new NextRequest(`http://localhost:3000${url}`, { headers: { cookie } });
}

function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

describe("reports", () => {
  it("reconciles sales, menu performance, inventory, and P&L totals against known fixture data", async () => {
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

    const category = await createMenuCategory(restaurant.id);
    const item = await createMenuItem({
      restaurantId: restaurant.id,
      categoryId: category.id,
      name: "Butter Chicken",
      basePrice: 300,
    });
    const paneer = await createIngredient({
      restaurantId: restaurant.id,
      name: "Paneer",
      currentStock: 1000,
      costPerUnit: 0.5,
    });

    // In-range order: 2 units @ 300 = 600 subtotal, 10% discount = 60, tax 5% of 540 = 27, total 567.
    const inRangeOrder = await testDb.order.create({
      data: {
        restaurantId: restaurant.id,
        createdById: owner.id,
        orderType: "TAKEAWAY",
        status: "COMPLETED",
        subtotal: 600,
        discountType: "PERCENTAGE",
        discountValue: 10,
        taxAmount: 27,
        total: 567,
        createdAt: daysAgo(1),
        items: {
          create: [{ menuItemId: item.id, quantity: 2, unitPrice: 300, status: "SERVED" }],
        },
        payments: { create: [{ method: "CASH", amount: 567 }] },
      },
    });

    // Out-of-range order (31 days ago, outside the default 30-day window) — must be excluded.
    await testDb.order.create({
      data: {
        restaurantId: restaurant.id,
        createdById: owner.id,
        orderType: "TAKEAWAY",
        status: "COMPLETED",
        subtotal: 1000,
        taxAmount: 50,
        total: 1050,
        createdAt: daysAgo(40),
        items: { create: [{ menuItemId: item.id, quantity: 5, unitPrice: 300, status: "SERVED" }] },
        payments: { create: [{ method: "UPI", amount: 1050 }] },
      },
    });

    // Stock deduction (SALE_DEDUCTION) tied to the in-range order: 200g Paneer @ 0.5 = 100.
    await testDb.inventoryTransaction.create({
      data: {
        restaurantId: restaurant.id,
        ingredientId: paneer.id,
        type: "SALE_DEDUCTION",
        quantity: -200,
        orderId: inRangeOrder.id,
        createdById: owner.id,
        createdAt: daysAgo(1),
      },
    });
    // Purchase transaction, also in range.
    await testDb.inventoryTransaction.create({
      data: {
        restaurantId: restaurant.id,
        ingredientId: paneer.id,
        type: "PURCHASE_IN",
        quantity: 500,
        createdById: owner.id,
        createdAt: daysAgo(2),
      },
    });

    await testDb.expense.create({
      data: {
        restaurantId: restaurant.id,
        createdById: owner.id,
        category: "Utilities",
        amount: 200,
        expenseDate: daysAgo(1),
      },
    });

    // --- Sales report ---
    const salesRes = await salesRoute(req("/api/reports/sales?days=30", cookie));
    expect(salesRes.status).toBe(200);
    const sales = (await salesRes.json()).data;
    expect(sales.orderCount).toBe(1);
    expect(sales.revenue).toBe("567");
    expect(sales.taxCollected).toBe("27");
    expect(sales.discountTotal).toBe("60");
    expect(sales.avgOrderValue).toBe("567");
    const cash = sales.byPaymentMethod.find((m: { method: string }) => m.method === "CASH");
    expect(cash.amount).toBe("567");

    // --- Menu performance ---
    const menuRes = await menuRoute(req("/api/reports/menu-performance?days=30", cookie));
    const menu = (await menuRes.json()).data;
    expect(menu).toHaveLength(1);
    expect(menu[0]).toMatchObject({ name: "Butter Chicken", qty: 2, revenue: "600", sharePercent: "100" });

    // --- Inventory report ---
    const invRes = await inventoryRoute(req("/api/reports/inventory?days=30", cookie));
    const inv = (await invRes.json()).data;
    const paneerRow = inv.find((r: { name: string }) => r.name === "Paneer");
    expect(paneerRow.consumed).toBe("200");
    expect(paneerRow.purchased).toBe("500");
    expect(paneerRow.wastage).toBe("0");

    // --- P&L ---
    const pnlRes = await pnlRoute(req("/api/reports/pnl?days=30", cookie));
    const pnl = (await pnlRes.json()).data;
    // foodCost = 200 * 0.5 = 100
    expect(pnl.foodCost).toBe("100");
    expect(pnl.revenue).toBe("567");
    expect(pnl.expenseTotal).toBe("200");
    // grossProfit = 567 - 100 - 200 = 267
    expect(pnl.grossProfit).toBe("267");
    expect(pnl.expenses).toHaveLength(1);
  });

  it("requires authentication", async () => {
    const res = await salesRoute(new NextRequest("http://localhost:3000/api/reports/sales"));
    expect(res.status).toBe(401);
  });

  // Kitchen can never actually reach this route in this build (login rejects it — see
  // app/api/auth/login/route.test.ts), but the RBAC middleware guarding every report
  // route must still be correct on its own terms, since the roadmap keeps Kitchen in
  // the role enum "so it can be enabled later" without silently misconfigured guards.
  it("forbids Kitchen from every financial report route, matching the roadmap's own example", async () => {
    const restaurant = await createRestaurant();
    const kitchen = await createUser({
      restaurantId: restaurant.id,
      email: "kitchen@demo.rest",
      password: "correct-password",
      role: "KITCHEN",
    });
    const cookie = `rms_session=${await signSessionToken({ userId: kitchen.id, restaurantId: restaurant.id, role: "KITCHEN" })}`;

    for (const route of [salesRoute, menuRoute, inventoryRoute, pnlRoute]) {
      const res = await route(req("/api/reports", cookie));
      expect(res.status).toBe(403);
    }
  });
});
