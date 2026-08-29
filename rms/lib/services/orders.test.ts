import { describe, it, expect } from "vitest";
import { isValidOrderTransition } from "@/lib/services/orders";
import type { OrderStatus } from "@/lib/generated/prisma/enums";

const ALL: OrderStatus[] = [
  "NEW",
  "CONFIRMED",
  "PREPARING",
  "READY",
  "SERVED",
  "COMPLETED",
  "CANCELLED",
  "HELD",
];

describe("isValidOrderTransition", () => {
  it.each([
    ["NEW", "CONFIRMED", true],
    ["NEW", "CANCELLED", true],
    ["CONFIRMED", "PREPARING", true],
    ["CONFIRMED", "CANCELLED", true],
    ["CONFIRMED", "HELD", true],
    ["PREPARING", "READY", true],
    ["PREPARING", "CANCELLED", true],
    ["READY", "SERVED", true],
    ["READY", "COMPLETED", true],
    ["SERVED", "COMPLETED", true],
    ["SERVED", "CANCELLED", true],
    ["HELD", "CONFIRMED", true],
    ["HELD", "CANCELLED", true],
  ] as const)("%s -> %s is valid: %s", (from, to, expected) => {
    expect(isValidOrderTransition(from, to)).toBe(expected);
  });

  it.each([
    ["NEW", "PREPARING"],
    ["NEW", "READY"],
    ["CONFIRMED", "COMPLETED"],
    ["PREPARING", "SERVED"],
    ["COMPLETED", "PREPARING"],
    ["CANCELLED", "CONFIRMED"],
  ] as const)("%s -> %s is invalid", (from, to) => {
    expect(isValidOrderTransition(from, to)).toBe(false);
  });

  it("treats a same-status transition as valid (no-op)", () => {
    for (const status of ALL) {
      expect(isValidOrderTransition(status, status)).toBe(true);
    }
  });

  it("COMPLETED and CANCELLED are terminal", () => {
    for (const to of ALL) {
      if (to === "COMPLETED") continue;
      expect(isValidOrderTransition("COMPLETED", to)).toBe(false);
    }
    for (const to of ALL) {
      if (to === "CANCELLED") continue;
      expect(isValidOrderTransition("CANCELLED", to)).toBe(false);
    }
  });
});
