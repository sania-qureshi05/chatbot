import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/expenses/route";
import { PATCH, DELETE } from "@/app/api/expenses/[id]/route";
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

describe("expenses API", () => {
  it("creates, lists, filters by category, updates, and deletes an expense", async () => {
    const { cookie } = await ownerSetup();

    const rentRes = await POST(
      req("/api/expenses", cookie, {
        method: "POST",
        body: { category: "Rent", amount: 85000, note: "August" },
      }),
    );
    expect(rentRes.status).toBe(201);
    const { data: rent } = await rentRes.json();

    await POST(
      req("/api/expenses", cookie, {
        method: "POST",
        body: { category: "Utilities", amount: 12400 },
      }),
    );

    const allRes = await GET(req("/api/expenses", cookie));
    expect((await allRes.json()).data).toHaveLength(2);

    const filteredRes = await GET(req("/api/expenses?category=Rent", cookie));
    const filtered = await filteredRes.json();
    expect(filtered.data).toHaveLength(1);
    expect(filtered.data[0].category).toBe("Rent");

    const updateRes = await PATCH(
      req(`/api/expenses/${rent.id}`, cookie, { method: "PATCH", body: { amount: 90000 } }),
      ctxFor(rent.id),
    );
    expect(updateRes.status).toBe(200);
    expect((await updateRes.json()).data.amount).toBe("90000");

    const delRes = await DELETE(req(`/api/expenses/${rent.id}`, cookie), ctxFor(rent.id));
    expect(delRes.status).toBe(200);
    const afterDelete = await GET(req("/api/expenses", cookie));
    expect((await afterDelete.json()).data).toHaveLength(1);
  });

  it("rejects a non-positive amount", async () => {
    const { cookie } = await ownerSetup();
    const res = await POST(
      req("/api/expenses", cookie, { method: "POST", body: { category: "Misc", amount: 0 } }),
    );
    expect(res.status).toBe(400);
  });

  it("requires authentication", async () => {
    const res = await GET(new NextRequest("http://localhost:3000/api/expenses"));
    expect(res.status).toBe(401);
  });
});
