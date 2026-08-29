import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { signSessionToken } from "@/lib/auth/session";

describe("proxy", () => {
  it("redirects an unauthenticated request to /login", async () => {
    const req = new NextRequest("http://localhost:3000/");
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("lets an unauthenticated request through to /login itself", async () => {
    const req = new NextRequest("http://localhost:3000/login");
    const res = await proxy(req);
    expect(res.status).toBe(200);
  });

  it("redirects an authenticated request away from /login", async () => {
    const token = await signSessionToken({
      userId: "u1",
      restaurantId: "r1",
      role: "OWNER",
    });
    const req = new NextRequest("http://localhost:3000/login", {
      headers: { cookie: `rms_session=${token}` },
    });
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/dashboard");
  });

  it("lets an authenticated request through to a protected page", async () => {
    const token = await signSessionToken({
      userId: "u1",
      restaurantId: "r1",
      role: "OWNER",
    });
    const req = new NextRequest("http://localhost:3000/", {
      headers: { cookie: `rms_session=${token}` },
    });
    const res = await proxy(req);
    expect(res.status).toBe(200);
  });
});
