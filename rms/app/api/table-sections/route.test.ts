import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { PATCH as updateSectionRoute, DELETE as deleteSectionRoute } from "@/app/api/table-sections/[id]/route";
import { PATCH as updateTableRoute, DELETE as deleteTableRoute } from "@/app/api/tables/[id]/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser, createTableSection, createTable } from "@/tests/helpers/fixtures";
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

describe("table sections — edit/delete", () => {
  it("renames a section and rejects a rename that collides with another section", async () => {
    const { restaurant, cookie } = await ownerSetup();
    const patio = await createTableSection(restaurant.id, "Patio");
    await createTableSection(restaurant.id, "Main Hall");

    const res = await updateSectionRoute(
      req(`/api/table-sections/${patio.id}`, cookie, { method: "PATCH", body: { name: "Garden" } }),
      ctxFor(patio.id),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).data.name).toBe("Garden");

    const conflict = await updateSectionRoute(
      req(`/api/table-sections/${patio.id}`, cookie, { method: "PATCH", body: { name: "Main Hall" } }),
      ctxFor(patio.id),
    );
    expect(conflict.status).toBe(409);
  });

  it("deletes an empty section, but refuses one that has ever had a table (even a removed one)", async () => {
    const { restaurant, cookie } = await ownerSetup();
    const section = await createTableSection(restaurant.id);
    const table = await createTable({ restaurantId: restaurant.id, sectionId: section.id });

    const blocked = await deleteSectionRoute(
      req(`/api/table-sections/${section.id}`, cookie),
      ctxFor(section.id),
    );
    expect(blocked.status).toBe(409);

    // Soft-deleting the table doesn't free up the section — RestaurantTable.sectionId
    // is a real FK, so the row (and the reference) still exists in the database.
    await testDb.restaurantTable.update({ where: { id: table.id }, data: { deletedAt: new Date() } });
    const stillBlocked = await deleteSectionRoute(
      req(`/api/table-sections/${section.id}`, cookie),
      ctxFor(section.id),
    );
    expect(stillBlocked.status).toBe(409);

    const emptySection = await createTableSection(restaurant.id, "Never used");
    const res = await deleteSectionRoute(
      req(`/api/table-sections/${emptySection.id}`, cookie),
      ctxFor(emptySection.id),
    );
    expect(res.status).toBe(200);
  });
});

describe("tables — edit/delete", () => {
  it("edits a table's name and capacity", async () => {
    const { restaurant, cookie } = await ownerSetup();
    const section = await createTableSection(restaurant.id);
    const table = await createTable({ restaurantId: restaurant.id, sectionId: section.id, name: "T1", capacity: 4 });

    const res = await updateTableRoute(
      req(`/api/tables/${table.id}`, cookie, {
        method: "PATCH",
        body: { name: "T1-Renamed", capacity: 6 },
      }),
      ctxFor(table.id),
    );
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.name).toBe("T1-Renamed");
    expect(data.capacity).toBe(6);
  });

  it("deletes an Available table but refuses one that isn't Available", async () => {
    const { restaurant, cookie } = await ownerSetup();
    const section = await createTableSection(restaurant.id);
    const occupied = await createTable({
      restaurantId: restaurant.id,
      sectionId: section.id,
      status: "OCCUPIED",
    });

    const blocked = await deleteTableRoute(req(`/api/tables/${occupied.id}`, cookie), ctxFor(occupied.id));
    expect(blocked.status).toBe(409);

    const available = await createTable({ restaurantId: restaurant.id, sectionId: section.id, name: "T2" });
    const res = await deleteTableRoute(req(`/api/tables/${available.id}`, cookie), ctxFor(available.id));
    expect(res.status).toBe(200);
  });
});
