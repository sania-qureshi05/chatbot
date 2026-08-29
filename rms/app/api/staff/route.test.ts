import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/staff/route";
import { PATCH } from "@/app/api/staff/[id]/route";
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

async function setup(role: "OWNER" | "MANAGER") {
  const restaurant = await createRestaurant();
  const user = await createUser({
    restaurantId: restaurant.id,
    email: `${role.toLowerCase()}@demo.rest`,
    password: "correct-password",
    role,
  });
  const token = await signSessionToken({ userId: user.id, restaurantId: restaurant.id, role });
  return { restaurant, user, cookie: `rms_session=${token}` };
}

describe("staff API", () => {
  it("Owner creates any role and gets a temporary password back, never a password hash", async () => {
    const { cookie } = await setup("OWNER");

    const res = await POST(
      req("/api/staff", cookie, {
        method: "POST",
        body: { name: "Priya Nair", email: "priya@demo.rest", role: "MANAGER" },
      }),
    );
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data.temporaryPassword).toBeTruthy();
    expect(data.passwordHash).toBeUndefined();
    expect(data.role).toBe("MANAGER");

    const listRes = await GET(req("/api/staff", cookie));
    const { data: list } = await listRes.json();
    expect(list.every((u: { passwordHash?: string }) => u.passwordHash === undefined)).toBe(true);
  });

  it("Manager cannot create an Owner or Manager account", async () => {
    const { cookie } = await setup("MANAGER");
    const res = await POST(
      req("/api/staff", cookie, {
        method: "POST",
        body: { name: "New Owner", email: "new-owner@demo.rest", role: "OWNER" },
      }),
    );
    expect(res.status).toBe(403);
  });

  it("Manager can create a Cashier account", async () => {
    const { cookie } = await setup("MANAGER");
    const res = await POST(
      req("/api/staff", cookie, {
        method: "POST",
        body: { name: "Sameer", email: "sameer@demo.rest", role: "CASHIER" },
      }),
    );
    expect(res.status).toBe(201);
  });

  it("rejects a duplicate email", async () => {
    const { cookie } = await setup("OWNER");
    await POST(
      req("/api/staff", cookie, {
        method: "POST",
        body: { name: "Anil", email: "anil@demo.rest", role: "WAITER" },
      }),
    );
    const res = await POST(
      req("/api/staff", cookie, {
        method: "POST",
        body: { name: "Anil Duplicate", email: "anil@demo.rest", role: "WAITER" },
      }),
    );
    expect(res.status).toBe(409);
  });

  it("Manager cannot deactivate an Owner/Manager account, but Owner can", async () => {
    const { restaurant, cookie: managerCookie } = await setup("MANAGER");
    const otherOwner = await createUser({
      restaurantId: restaurant.id,
      email: "owner2@demo.rest",
      password: "correct-password",
      role: "OWNER",
    });

    const deniedRes = await PATCH(
      req(`/api/staff/${otherOwner.id}`, managerCookie, {
        method: "PATCH",
        body: { isActive: false },
      }),
      ctxFor(otherOwner.id),
    );
    expect(deniedRes.status).toBe(403);

    const ownerToken = await signSessionToken({
      userId: otherOwner.id,
      restaurantId: restaurant.id,
      role: "OWNER",
    });
    const ownerCookie = `rms_session=${ownerToken}`;
    const allowedRes = await PATCH(
      req(`/api/staff/${otherOwner.id}`, ownerCookie, {
        method: "PATCH",
        body: { isActive: false },
      }),
      ctxFor(otherOwner.id),
    );
    expect(allowedRes.status).toBe(200);
    expect((await allowedRes.json()).data.isActive).toBe(false);

    const auditEntries = await testDb.auditLog.findMany({
      where: { entityId: otherOwner.id, action: "STAFF_DEACTIVATE" },
    });
    expect(auditEntries).toHaveLength(1);
  });
});
