import { describe, it, expect } from "vitest";
import { getVisibleNavGroups } from "@/components/layout/nav-config";

function flatKeys(role: "OWNER" | "MANAGER") {
  return getVisibleNavGroups(role)
    .flatMap((g) => g.items)
    .map((i) => i.key);
}

describe("getVisibleNavGroups", () => {
  it("shows the Owner everything, including Settings", () => {
    const keys = flatKeys("OWNER");
    expect(keys).toContain("settings");
    expect(keys).toContain("mapping");
    expect(keys).toContain("dashboard");
  });

  it("hides Settings from the Manager but keeps Channel mapping", () => {
    const keys = flatKeys("MANAGER");
    expect(keys).not.toContain("settings");
    expect(keys).toContain("mapping");
  });

  it("never drops a group down to zero items without removing the group", () => {
    for (const role of ["OWNER", "MANAGER"] as const) {
      for (const group of getVisibleNavGroups(role)) {
        expect(group.items.length).toBeGreaterThan(0);
      }
    }
  });

  it("shows Owner and Manager the same items everywhere except Settings", () => {
    const ownerKeys = new Set(flatKeys("OWNER"));
    const managerKeys = new Set(flatKeys("MANAGER"));
    const diff = [...ownerKeys].filter((k) => !managerKeys.has(k));
    expect(diff).toEqual(["settings"]);
  });
});
