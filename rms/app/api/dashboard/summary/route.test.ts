import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/dashboard/summary/route";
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

function summaryRequest(cookie?: string) {
  return new NextRequest("http://localhost:3000/api/dashboard/summary", {
    headers: cookie ? { cookie } : {},
  });
}

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await testDb.$disconnect();
});

describe("GET /api/dashboard/summary", () => {
  it("returns 401 with no session", async () => {
    const res = await GET(summaryRequest());
    expect(res.status).toBe(401);
  });

  it("reflects real live data — no stubbed values remain", async () => {
    const restaurant = await createRestaurant();
    const user = await createUser({
      restaurantId: restaurant.id,
      email: "owner@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });
    const token = await signSessionToken({
      userId: user.id,
      restaurantId: restaurant.id,
      role: "OWNER",
    });

    const section = await createTableSection(restaurant.id);
    await createTable({ restaurantId: restaurant.id, sectionId: section.id, name: "T1", status: "OCCUPIED" });
    await createTable({ restaurantId: restaurant.id, sectionId: section.id, name: "T2" });

    const category = await createMenuCategory(restaurant.id);
    const item = await createMenuItem({
      restaurantId: restaurant.id,
      categoryId: category.id,
      name: "Butter Chicken",
      basePrice: 300,
    });
    await testDb.order.create({
      data: {
        restaurantId: restaurant.id,
        createdById: user.id,
        orderType: "TAKEAWAY",
        status: "COMPLETED",
        subtotal: 300,
        taxAmount: 15,
        total: 315,
        items: { create: [{ menuItemId: item.id, quantity: 1, unitPrice: 300, status: "SERVED" }] },
        payments: { create: [{ method: "CASH", amount: 315 }] },
      },
    });

    await createIngredient({
      restaurantId: restaurant.id,
      name: "Butter",
      currentStock: 5,
      reorderThreshold: 1000,
    });

    const res = await GET(summaryRequest(`rms_session=${token}`));
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.sales).toEqual({ revenue: "315", orderCount: 1, avgOrderValue: "315" });
    expect(body.tables).toEqual({ available: 1, occupied: 1, billing: 0, reserved: 0, total: 2 });
    expect(body.lowStock).toHaveLength(1);
    expect(body.lowStock[0].name).toBe("Butter");
    expect(body.topItems[0]).toMatchObject({ name: "Butter Chicken", qty: 1, revenue: "300" });
    expect(body.salesTrend).toHaveLength(7);
    expect(body.kitchen).toEqual({ activeOrders: 0, inKitchen: 0 });
  });
});
