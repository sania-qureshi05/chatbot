import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET as suppliersRoute, POST as createSupplierRoute } from "@/app/api/suppliers/route";
import { PATCH as updateSupplierRoute, DELETE as deleteSupplierRoute } from "@/app/api/suppliers/[id]/route";
import { GET as purchasesRoute, POST as createPurchaseRoute } from "@/app/api/purchases/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser, createIngredient } from "@/tests/helpers/fixtures";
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

describe("suppliers API", () => {
  it("creates, lists, updates, and soft-deletes a supplier", async () => {
    const { cookie } = await ownerSetup();

    const createRes = await createSupplierRoute(
      req("/api/suppliers", cookie, {
        method: "POST",
        body: { name: "Ghosh Dairy", contactName: "Amit Ghosh", phone: "98200 11223" },
      }),
    );
    expect(createRes.status).toBe(201);
    const { data: supplier } = await createRes.json();

    const listRes = await suppliersRoute(req("/api/suppliers", cookie));
    expect((await listRes.json()).data).toHaveLength(1);

    const updateRes = await updateSupplierRoute(
      req(`/api/suppliers/${supplier.id}`, cookie, {
        method: "PATCH",
        body: { phone: "99000 00000" },
      }),
      ctxFor(supplier.id),
    );
    expect(updateRes.status).toBe(200);
    expect((await updateRes.json()).data.phone).toBe("99000 00000");

    const delRes = await deleteSupplierRoute(
      req(`/api/suppliers/${supplier.id}`, cookie),
      ctxFor(supplier.id),
    );
    expect(delRes.status).toBe(200);
    const listAfter = await suppliersRoute(req("/api/suppliers", cookie));
    expect((await listAfter.json()).data).toHaveLength(0);
  });

  it("rejects a duplicate supplier name", async () => {
    const { cookie } = await ownerSetup();
    await createSupplierRoute(
      req("/api/suppliers", cookie, { method: "POST", body: { name: "Metro Cash & Carry" } }),
    );
    const res = await createSupplierRoute(
      req("/api/suppliers", cookie, { method: "POST", body: { name: "Metro Cash & Carry" } }),
    );
    expect(res.status).toBe(409);
  });
});

describe("purchases API", () => {
  it("restocks ingredients, updates cost, and creates matching PURCHASE_IN transactions", async () => {
    const { restaurant, cookie } = await ownerSetup();
    const supplierRes = await createSupplierRoute(
      req("/api/suppliers", cookie, { method: "POST", body: { name: "Fresh Farm Poultry" } }),
    );
    const { data: supplier } = await supplierRes.json();

    const chicken = await createIngredient({
      restaurantId: restaurant.id,
      name: "Chicken",
      currentStock: 500,
      costPerUnit: 0.25,
    });
    const rice = await createIngredient({
      restaurantId: restaurant.id,
      name: "Basmati rice",
      currentStock: 2000,
      costPerUnit: 0.08,
    });

    const res = await createPurchaseRoute(
      req("/api/purchases", cookie, {
        method: "POST",
        body: {
          supplierId: supplier.id,
          lines: [
            { ingredientId: chicken.id, quantity: 1000, unitCost: 0.28 },
            { ingredientId: rice.id, quantity: 5000, unitCost: 0.09 },
          ],
        },
      }),
    );
    expect(res.status).toBe(201);
    const { data: purchase } = await res.json();
    // 1000*0.28 + 5000*0.09 = 280 + 450 = 730
    expect(purchase.totalAmount).toBe("730");
    expect(purchase.items).toHaveLength(2);

    const updatedChicken = await testDb.ingredient.findUniqueOrThrow({ where: { id: chicken.id } });
    expect(updatedChicken.currentStock.toString()).toBe("1500");
    expect(updatedChicken.costPerUnit.toString()).toBe("0.28"); // last-cost-wins

    const updatedRice = await testDb.ingredient.findUniqueOrThrow({ where: { id: rice.id } });
    expect(updatedRice.currentStock.toString()).toBe("7000");
    expect(updatedRice.costPerUnit.toString()).toBe("0.09");

    const txns = await testDb.inventoryTransaction.findMany({
      where: { ingredientId: { in: [chicken.id, rice.id] }, type: "PURCHASE_IN" },
    });
    expect(txns).toHaveLength(2);
    const chickenTxn = txns.find((t) => t.ingredientId === chicken.id)!;
    expect(chickenTxn.quantity.toString()).toBe("1000");
    expect(chickenTxn.purchaseItemId).not.toBeNull();

    const listRes = await purchasesRoute(req("/api/purchases", cookie));
    expect((await listRes.json()).data).toHaveLength(1);
  });

  it("rejects an unknown supplier or ingredient", async () => {
    const { restaurant, cookie } = await ownerSetup();
    const ingredient = await createIngredient({ restaurantId: restaurant.id });

    const badSupplier = await createPurchaseRoute(
      req("/api/purchases", cookie, {
        method: "POST",
        body: {
          supplierId: "does-not-exist",
          lines: [{ ingredientId: ingredient.id, quantity: 10, unitCost: 1 }],
        },
      }),
    );
    expect(badSupplier.status).toBe(400);

    const supplierRes = await createSupplierRoute(
      req("/api/suppliers", cookie, { method: "POST", body: { name: "Test Supplier" } }),
    );
    const { data: supplier } = await supplierRes.json();
    const badIngredient = await createPurchaseRoute(
      req("/api/purchases", cookie, {
        method: "POST",
        body: {
          supplierId: supplier.id,
          lines: [{ ingredientId: "does-not-exist", quantity: 10, unitCost: 1 }],
        },
      }),
    );
    expect(badIngredient.status).toBe(400);
  });

  it("requires authentication", async () => {
    const res = await purchasesRoute(new NextRequest("http://localhost:3000/api/purchases"));
    expect(res.status).toBe(401);
  });
});
