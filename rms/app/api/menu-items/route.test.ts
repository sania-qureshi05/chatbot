import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/menu-items/route";
import { PATCH, DELETE } from "@/app/api/menu-items/[id]/route";
import { POST as createCategory } from "@/app/api/menu-categories/route";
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
  const cookie = `rms_session=${token}`;

  const categoryRes = await createCategory(
    req("/api/menu-categories", cookie, {
      method: "POST",
      body: { name: "Mains" },
    }),
  );
  const { data: category } = await categoryRes.json();

  return { restaurant, owner, cookie, category };
}

describe("menu items API", () => {
  it("creates an item, lists it, and updates its price with an audit log entry", async () => {
    const { cookie, category, owner } = await ownerSetup();

    const createRes = await POST(
      req("/api/menu-items", cookie, {
        method: "POST",
        body: { categoryId: category.id, name: "Butter Chicken", basePrice: 380 },
      }),
    );
    expect(createRes.status).toBe(201);
    const { data: item } = await createRes.json();
    expect(item.name).toBe("Butter Chicken");

    const listRes = await GET(req("/api/menu-items", cookie));
    expect((await listRes.json()).data).toHaveLength(1);

    const updateRes = await PATCH(
      req(`/api/menu-items/${item.id}`, cookie, { method: "PATCH", body: { basePrice: 420 } }),
      ctxFor(item.id),
    );
    expect(updateRes.status).toBe(200);
    expect((await updateRes.json()).data.basePrice).toBe("420");

    const auditEntries = await testDb.auditLog.findMany({ where: { entityId: item.id } });
    expect(auditEntries).toHaveLength(1);
    expect(auditEntries[0]).toMatchObject({
      action: "PRICE_CHANGE",
      entityType: "MenuItem",
      userId: owner.id,
      before: { basePrice: "380" },
      after: { basePrice: "420" },
    });
  });

  it("rejects a non-positive price", async () => {
    const { cookie, category } = await ownerSetup();
    const res = await POST(
      req("/api/menu-items", cookie, {
        method: "POST",
        body: { categoryId: category.id, name: "Free Item", basePrice: 0 },
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.fields).toHaveProperty("basePrice");
  });

  it("rejects an unknown category", async () => {
    const { cookie } = await ownerSetup();
    const res = await POST(
      req("/api/menu-items", cookie, {
        method: "POST",
        body: { categoryId: "does-not-exist", name: "Mystery Dish", basePrice: 100 },
      }),
    );
    expect(res.status).toBe(400);
  });

  it("cascades availability toggle to linked ChannelMenuMapping rows", async () => {
    const { cookie, category, restaurant } = await ownerSetup();
    const createRes = await POST(
      req("/api/menu-items", cookie, {
        method: "POST",
        body: { categoryId: category.id, name: "Chicken Biryani", basePrice: 340 },
      }),
    );
    const { data: item } = await createRes.json();

    await testDb.channelMenuMapping.create({
      data: {
        restaurantId: restaurant.id,
        menuItemId: item.id,
        channel: "ZOMATO",
        externalItemId: "ZM-1",
        isActive: true,
      },
    });

    const res = await PATCH(
      req(`/api/menu-items/${item.id}`, cookie, { method: "PATCH", body: { isAvailable: false } }),
      ctxFor(item.id),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.isAvailable).toBe(false);
    // The response body's own nested channelMenuMappings must reflect the cascade,
    // not a pre-cascade snapshot from before the ChannelMenuMapping update landed.
    expect(body.data.channelMenuMappings).toEqual([expect.objectContaining({ isActive: false })]);

    const mapping = await testDb.channelMenuMapping.findFirst({ where: { menuItemId: item.id } });
    expect(mapping?.isActive).toBe(false);
  });

  it("soft-deletes an item and audit-logs it, excluding it from future listings", async () => {
    const { cookie, category, owner } = await ownerSetup();
    const createRes = await POST(
      req("/api/menu-items", cookie, {
        method: "POST",
        body: { categoryId: category.id, name: "Discontinued Dish", basePrice: 200 },
      }),
    );
    const { data: item } = await createRes.json();

    const delRes = await DELETE(req(`/api/menu-items/${item.id}`, cookie), ctxFor(item.id));
    expect(delRes.status).toBe(200);

    const listRes = await GET(req("/api/menu-items", cookie));
    expect((await listRes.json()).data).toHaveLength(0);

    const auditEntries = await testDb.auditLog.findMany({
      where: { entityId: item.id, action: "MENU_DELETE" },
    });
    expect(auditEntries).toHaveLength(1);
    expect(auditEntries[0].userId).toBe(owner.id);
  });

  it("requires authentication", async () => {
    const res = await GET(new NextRequest("http://localhost:3000/api/menu-items"));
    expect(res.status).toBe(401);
  });
});
