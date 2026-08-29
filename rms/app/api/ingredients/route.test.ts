import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/ingredients/route";
import { PATCH, DELETE } from "@/app/api/ingredients/[id]/route";
import { POST as adjustRoute } from "@/app/api/ingredients/[id]/adjust/route";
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
  return { restaurant, owner, cookie: `rms_session=${token}` };
}

describe("ingredients API", () => {
  it("creates, lists, updates, and soft-deletes an ingredient", async () => {
    const { cookie } = await ownerSetup();

    const createRes = await POST(
      req("/api/ingredients", cookie, {
        method: "POST",
        body: { name: "Paneer", unit: "g", reorderThreshold: 2000, costPerUnit: 0.42 },
      }),
    );
    expect(createRes.status).toBe(201);
    const { data: ingredient } = await createRes.json();
    expect(ingredient.currentStock).toBe("0");

    const listRes = await GET(req("/api/ingredients", cookie));
    expect((await listRes.json()).data).toHaveLength(1);

    const updateRes = await PATCH(
      req(`/api/ingredients/${ingredient.id}`, cookie, {
        method: "PATCH",
        body: { costPerUnit: 0.5 },
      }),
      ctxFor(ingredient.id),
    );
    expect(updateRes.status).toBe(200);
    expect((await updateRes.json()).data.costPerUnit).toBe("0.5");

    const delRes = await DELETE(req(`/api/ingredients/${ingredient.id}`, cookie), ctxFor(ingredient.id));
    expect(delRes.status).toBe(200);
    const listAfter = await GET(req("/api/ingredients", cookie));
    expect((await listAfter.json()).data).toHaveLength(0);
  });

  it("rejects a duplicate ingredient name", async () => {
    const { cookie } = await ownerSetup();
    await POST(
      req("/api/ingredients", cookie, {
        method: "POST",
        body: { name: "Chicken", unit: "g", reorderThreshold: 1000, costPerUnit: 0.2 },
      }),
    );
    const res = await POST(
      req("/api/ingredients", cookie, {
        method: "POST",
        body: { name: "Chicken", unit: "g", reorderThreshold: 1000, costPerUnit: 0.2 },
      }),
    );
    expect(res.status).toBe(409);
  });

  it("requires authentication", async () => {
    const res = await GET(new NextRequest("http://localhost:3000/api/ingredients"));
    expect(res.status).toBe(401);
  });
});

describe("stock adjustment", () => {
  it("adjusts stock up and down with a reason, and audit-logs it", async () => {
    const { cookie, owner } = await ownerSetup();
    const createRes = await POST(
      req("/api/ingredients", cookie, {
        method: "POST",
        body: { name: "Butter", unit: "g", reorderThreshold: 1000, costPerUnit: 0.55 },
      }),
    );
    const { data: ingredient } = await createRes.json();

    const stockIn = await adjustRoute(
      req(`/api/ingredients/${ingredient.id}/adjust`, cookie, {
        method: "POST",
        body: { quantity: 500, type: "MANUAL_ADJUSTMENT", reason: "Initial stock count correction" },
      }),
      ctxFor(ingredient.id),
    );
    expect(stockIn.status).toBe(200);
    expect((await stockIn.json()).data.currentStock).toBe("500");

    const wastage = await adjustRoute(
      req(`/api/ingredients/${ingredient.id}/adjust`, cookie, {
        method: "POST",
        body: { quantity: -50, type: "WASTAGE", reason: "Spoiled batch" },
      }),
      ctxFor(ingredient.id),
    );
    expect(wastage.status).toBe(200);
    expect((await wastage.json()).data.currentStock).toBe("450");

    const auditEntries = await testDb.auditLog.findMany({
      where: { entityId: ingredient.id, action: "STOCK_ADJUST" },
    });
    expect(auditEntries).toHaveLength(2);
    expect(auditEntries[0].userId).toBe(owner.id);

    const txns = await testDb.inventoryTransaction.findMany({ where: { ingredientId: ingredient.id } });
    expect(txns).toHaveLength(2);
  });

  it("rejects an adjustment that would take stock below zero", async () => {
    const { cookie } = await ownerSetup();
    const createRes = await POST(
      req("/api/ingredients", cookie, {
        method: "POST",
        body: { name: "Cream", unit: "ml", reorderThreshold: 500, costPerUnit: 0.3 },
      }),
    );
    const { data: ingredient } = await createRes.json();

    const res = await adjustRoute(
      req(`/api/ingredients/${ingredient.id}/adjust`, cookie, {
        method: "POST",
        body: { quantity: -10, type: "WASTAGE", reason: "test" },
      }),
      ctxFor(ingredient.id),
    );
    expect(res.status).toBe(409);
  });

  it("requires a reason", async () => {
    const { cookie } = await ownerSetup();
    const createRes = await POST(
      req("/api/ingredients", cookie, {
        method: "POST",
        body: { name: "Onion", unit: "g", reorderThreshold: 500, costPerUnit: 0.04 },
      }),
    );
    const { data: ingredient } = await createRes.json();

    const res = await adjustRoute(
      req(`/api/ingredients/${ingredient.id}/adjust`, cookie, {
        method: "POST",
        body: { quantity: 100, type: "MANUAL_ADJUSTMENT", reason: "hi" },
      }),
      ctxFor(ingredient.id),
    );
    expect(res.status).toBe(400);
  });
});
