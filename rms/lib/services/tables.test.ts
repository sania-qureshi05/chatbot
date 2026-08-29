import { describe, it, expect } from "vitest";
import { isValidTableTransition } from "@/lib/services/tables";
import type { TableStatus } from "@/lib/generated/prisma/enums";

const ALL: TableStatus[] = ["AVAILABLE", "OCCUPIED", "BILLING", "RESERVED"];

describe("isValidTableTransition", () => {
  it.each([
    ["AVAILABLE", "OCCUPIED", true],
    ["AVAILABLE", "RESERVED", true],
    ["OCCUPIED", "BILLING", true],
    ["OCCUPIED", "AVAILABLE", true],
    ["BILLING", "AVAILABLE", true],
    ["RESERVED", "OCCUPIED", true],
    ["RESERVED", "AVAILABLE", true],
  ] as const)("%s -> %s is valid: %s", (from, to, expected) => {
    expect(isValidTableTransition(from, to)).toBe(expected);
  });

  it.each([
    ["AVAILABLE", "BILLING"],
    ["BILLING", "OCCUPIED"],
    ["BILLING", "RESERVED"],
    ["OCCUPIED", "RESERVED"],
  ] as const)("%s -> %s is invalid (needs an override)", (from, to) => {
    expect(isValidTableTransition(from, to)).toBe(false);
  });

  it("treats a same-status transition as valid (no-op)", () => {
    for (const status of ALL) {
      expect(isValidTableTransition(status, status)).toBe(true);
    }
  });
});
