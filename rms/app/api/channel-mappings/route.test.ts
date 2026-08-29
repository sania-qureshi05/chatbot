import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/channel-mappings/route";
import { PATCH, DELETE } from "@/app/api/channel-mappings/[id]/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser, createMenuCategory, createMenuItem } from "@/tests/helpers/fixtures";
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
  const category = await createMenuCategory(restaurant.id);
  const item = await createMenuItem({ restaurantId: restaurant.id, categoryId: category.id, basePrice: 300 });
  return { restaurant, cookie, item };
}

describe("channel mappings API", () => {
  it("creates, lists, toggles, and deletes a mapping; starts active only if the item is available", async () => {
    const { cookie, item } = await ownerSetup();

    const createRes = await POST(
      req("/api/channel-mappings", cookie, {
        method: "POST",
        body: { menuItemId: item.id, channel: "ZOMATO", externalItemId: "ZM-1001", channelPrice: 340 },
      }),
    );
    expect(createRes.status).toBe(201);
    const { data: mapping } = await createRes.json();
    expect(mapping.isActive).toBe(true);

    const listRes = await GET(req("/api/channel-mappings", cookie));
    expect((await listRes.json()).data).toHaveLength(1);

    const toggleRes = await PATCH(
      req(`/api/channel-mappings/${mapping.id}`, cookie, { method: "PATCH", body: { isActive: false } }),
      ctxFor(mapping.id),
    );
    expect(toggleRes.status).toBe(200);
    expect((await toggleRes.json()).data.isActive).toBe(false);

    const delRes = await DELETE(req(`/api/channel-mappings/${mapping.id}`, cookie), ctxFor(mapping.id));
    expect(delRes.status).toBe(200);
    const listAfter = await GET(req("/api/channel-mappings", cookie));
    expect((await listAfter.json()).data).toHaveLength(0);
  });

  it("rejects a duplicate (channel, externalItemId) mapping", async () => {
    const { cookie, item } = await ownerSetup();
    await POST(
      req("/api/channel-mappings", cookie, {
        method: "POST",
        body: { menuItemId: item.id, channel: "ZOMATO", externalItemId: "ZM-1001" },
      }),
    );
    const res = await POST(
      req("/api/channel-mappings", cookie, {
        method: "POST",
        body: { menuItemId: item.id, channel: "ZOMATO", externalItemId: "ZM-1001" },
      }),
    );
    expect(res.status).toBe(409);
  });
});
