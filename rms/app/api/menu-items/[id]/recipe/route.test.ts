import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET, PUT } from "@/app/api/menu-items/[id]/recipe/route";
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
  const item = await createMenuItem({ restaurantId: restaurant.id, categoryId: category.id });
  return { restaurant, cookie, item };
}

describe("recipe API", () => {
  it("sets and replaces a recipe's ingredient lines", async () => {
    const { restaurant, cookie, item } = await ownerSetup();
    const paneer = await createIngredient({ restaurantId: restaurant.id, name: "Paneer" });
    const butter = await createIngredient({ restaurantId: restaurant.id, name: "Butter" });

    const setRes = await PUT(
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
    expect(setRes.status).toBe(200);
    expect((await setRes.json()).data).toHaveLength(2);

    const getRes = await GET(req(`/api/menu-items/${item.id}/recipe`, cookie), ctxFor(item.id));
    const { data: lines } = await getRes.json();
    expect(lines).toHaveLength(2);
    expect(lines.map((l: { ingredient: { name: string } }) => l.ingredient.name).sort()).toEqual([
      "Butter",
      "Paneer",
    ]);

    // Replacing drops the old lines entirely.
    const replaceRes = await PUT(
      req(`/api/menu-items/${item.id}/recipe`, cookie, {
        method: "PUT",
        body: { lines: [{ ingredientId: paneer.id, quantity: 200 }] },
      }),
      ctxFor(item.id),
    );
    const { data: replaced } = await replaceRes.json();
    expect(replaced).toHaveLength(1);
    expect(replaced[0].quantity).toBe("200");
  });

  it("rejects an ingredient that doesn't belong to the restaurant", async () => {
    const { cookie, item } = await ownerSetup();
    const otherRestaurant = await createRestaurant({ name: "Other" });
    const foreignIngredient = await createIngredient({ restaurantId: otherRestaurant.id });

    const res = await PUT(
      req(`/api/menu-items/${item.id}/recipe`, cookie, {
        method: "PUT",
        body: { lines: [{ ingredientId: foreignIngredient.id, quantity: 10 }] },
      }),
      ctxFor(item.id),
    );
    expect(res.status).toBe(400);
  });
});
