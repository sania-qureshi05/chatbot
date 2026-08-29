import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/tables/route";
import { POST as createSection } from "@/app/api/table-sections/route";
import { resetDb, testDb } from "@/tests/helpers/db";
import { createRestaurant, createUser } from "@/tests/helpers/fixtures";
import { signSessionToken } from "@/lib/auth/session";

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await testDb.$disconnect();
});

async function ownerCookie() {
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
  return { restaurant, user, cookie: `rms_session=${token}` };
}

function req(
  url: string,
  cookie?: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: init?.method,
    body: init?.body,
    headers: { ...init?.headers, ...(cookie ? { cookie } : {}) },
  });
}

describe("tables API", () => {
  it("requires auth to list tables", async () => {
    const res = await GET(req("/api/tables"));
    expect(res.status).toBe(401);
  });

  it("creates a section then a table in it, and lists both", async () => {
    const { cookie } = await ownerCookie();

    const sectionRes = await createSection(
      req("/api/table-sections", cookie, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Main Hall" }),
      }),
    );
    expect(sectionRes.status).toBe(201);
    const { data: section } = await sectionRes.json();

    const tableRes = await POST(
      req("/api/tables", cookie, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sectionId: section.id, name: "T1", capacity: 4 }),
      }),
    );
    expect(tableRes.status).toBe(201);
    const { data: table } = await tableRes.json();
    expect(table).toMatchObject({ name: "T1", capacity: 4, status: "AVAILABLE" });

    const listRes = await GET(req("/api/tables", cookie));
    const { data: tables } = await listRes.json();
    expect(tables).toHaveLength(1);
    expect(tables[0].name).toBe("T1");
  });

  it("rejects a duplicate table name in the same restaurant", async () => {
    const { cookie } = await ownerCookie();
    const sectionRes = await createSection(
      req("/api/table-sections", cookie, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Main Hall" }),
      }),
    );
    const { data: section } = await sectionRes.json();

    const first = await POST(
      req("/api/tables", cookie, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sectionId: section.id, name: "T1", capacity: 4 }),
      }),
    );
    expect(first.status).toBe(201);

    const second = await POST(
      req("/api/tables", cookie, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sectionId: section.id, name: "T1", capacity: 2 }),
      }),
    );
    expect(second.status).toBe(409);
  });

  it("rejects invalid input with field errors", async () => {
    const { cookie } = await ownerCookie();
    const res = await POST(
      req("/api/tables", cookie, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sectionId: "", name: "", capacity: 0 }),
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.fields).toHaveProperty("name");
    expect(body.error.fields).toHaveProperty("capacity");
  });
});
