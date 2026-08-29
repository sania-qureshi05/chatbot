import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { PATCH, DELETE } from "@/app/api/menu-categories/[id]/route";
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
  return { restaurant, owner, cookie: `rms_session=${token}` };
}

describe("menu categories — edit/delete", () => {
  it("renames a category", async () => {
    const { restaurant, cookie } = await ownerSetup();
    const category = await createMenuCategory(restaurant.id, "Starters");

    const res = await PATCH(
      req(`/api/menu-categories/${category.id}`, cookie, { method: "PATCH", body: { name: "Small Plates" } }),
      ctxFor(category.id),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).data.name).toBe("Small Plates");
  });

  it("refuses to delete a category that still has items, to avoid orphaning them", async () => {
    const { restaurant, cookie } = await ownerSetup();
    const category = await createMenuCategory(restaurant.id);
    await createMenuItem({ restaurantId: restaurant.id, categoryId: category.id });

    const blocked = await DELETE(req(`/api/menu-categories/${category.id}`, cookie), ctxFor(category.id));
    expect(blocked.status).toBe(409);
  });

  it("deletes an empty category", async () => {
    const { restaurant, cookie } = await ownerSetup();
    const category = await createMenuCategory(restaurant.id);

    const res = await DELETE(req(`/api/menu-categories/${category.id}`, cookie), ctxFor(category.id));
    expect(res.status).toBe(200);
  });
});
