import { describe, it, expect } from "vitest";
import { isValidItemTransition } from "@/lib/services/kitchen";
import type { OrderStatus } from "@/lib/generated/prisma/enums";

describe("isValidItemTransition", () => {
  it.each([
    ["NEW", "PREPARING", true],
    ["PREPARING", "READY", true],
  ] as const)("%s -> %s is valid: %s", (from, to, expected) => {
    expect(isValidItemTransition(from, to)).toBe(expected);
  });

  it.each([
    ["NEW", "READY"],
    ["READY", "PREPARING"],
    ["READY", "NEW"],
    ["PREPARING", "NEW"],
    ["SERVED", "PREPARING"],
  ] as const)("%s -> %s is invalid", (from, to) => {
    expect(isValidItemTransition(from, to)).toBe(false);
  });

  it("treats a same-status transition as valid (no-op)", () => {
    const all: OrderStatus[] = [
      "NEW",
      "CONFIRMED",
      "PREPARING",
      "READY",
      "SERVED",
      "COMPLETED",
      "CANCELLED",
      "HELD",
    ];
    for (const status of all) {
      expect(isValidItemTransition(status, status)).toBe(true);
    }
  });
});
