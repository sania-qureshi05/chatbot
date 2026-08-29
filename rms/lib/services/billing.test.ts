import { describe, it, expect } from "vitest";
import { calcTotals, linePrice } from "@/lib/services/billing";

const exclusiveSettings = { taxRate: 5, taxInclusive: false as const, serviceChargeRate: 0 };

function fixed(totals: ReturnType<typeof calcTotals>) {
  return {
    subtotal: totals.subtotal.toFixed(2),
    discountAmount: totals.discountAmount.toFixed(2),
    taxAmount: totals.taxAmount.toFixed(2),
    serviceCharge: totals.serviceCharge.toFixed(2),
    roundOff: totals.roundOff.toFixed(2),
    total: totals.total.toFixed(2),
  };
}

describe("calcTotals", () => {
  it("computes subtotal, exclusive tax, no discount, no service charge", () => {
    const totals = calcTotals([{ unitPrice: 100, quantity: 2 }], null, exclusiveSettings);
    expect(fixed(totals)).toEqual({
      subtotal: "200.00",
      discountAmount: "0.00",
      taxAmount: "10.00",
      serviceCharge: "0.00",
      roundOff: "0.00",
      total: "210.00",
    });
  });

  it("adds a service charge on top of the taxable amount", () => {
    const totals = calcTotals([{ unitPrice: 100, quantity: 1 }], null, {
      taxRate: 5,
      taxInclusive: false,
      serviceChargeRate: 10,
    });
    expect(fixed(totals)).toEqual({
      subtotal: "100.00",
      discountAmount: "0.00",
      taxAmount: "5.00",
      serviceCharge: "10.00",
      roundOff: "0.00",
      total: "115.00",
    });
  });

  it("applies a percentage discount before tax", () => {
    const totals = calcTotals(
      [{ unitPrice: 100, quantity: 2 }],
      { type: "PERCENTAGE", value: 10 },
      exclusiveSettings,
    );
    expect(fixed(totals)).toEqual({
      subtotal: "200.00",
      discountAmount: "20.00",
      taxAmount: "9.00",
      serviceCharge: "0.00",
      roundOff: "0.00",
      total: "189.00",
    });
  });

  it("applies a fixed discount and rounds the total (ROUND_HALF_UP)", () => {
    const totals = calcTotals(
      [{ unitPrice: 100, quantity: 2 }],
      { type: "FIXED", value: 30 },
      exclusiveSettings,
    );
    // taxable 170, tax 8.5, raw 178.5 -> rounds up to 179
    expect(fixed(totals)).toEqual({
      subtotal: "200.00",
      discountAmount: "30.00",
      taxAmount: "8.50",
      serviceCharge: "0.00",
      roundOff: "0.50",
      total: "179.00",
    });
  });

  it("treats a 0 discount the same as no discount", () => {
    const withZero = calcTotals(
      [{ unitPrice: 100, quantity: 2 }],
      { type: "PERCENTAGE", value: 0 },
      exclusiveSettings,
    );
    const withNull = calcTotals([{ unitPrice: 100, quantity: 2 }], null, exclusiveSettings);
    expect(fixed(withZero)).toEqual(fixed(withNull));
  });

  it("clamps a discount that exceeds the subtotal to the subtotal (never goes negative)", () => {
    const totals = calcTotals(
      [{ unitPrice: 100, quantity: 2 }],
      { type: "FIXED", value: 500 },
      exclusiveSettings,
    );
    expect(fixed(totals)).toEqual({
      subtotal: "200.00",
      discountAmount: "200.00",
      taxAmount: "0.00",
      serviceCharge: "0.00",
      roundOff: "0.00",
      total: "0.00",
    });
  });

  it("handles a 100% percentage discount the same way", () => {
    const totals = calcTotals(
      [{ unitPrice: 100, quantity: 2 }],
      { type: "PERCENTAGE", value: 100 },
      exclusiveSettings,
    );
    expect(totals.total.toFixed(2)).toBe("0.00");
    expect(totals.discountAmount.toFixed(2)).toBe("200.00");
  });

  it("backs tax out of a tax-inclusive price instead of adding it on top", () => {
    const totals = calcTotals([{ unitPrice: 210, quantity: 1 }], null, {
      taxRate: 5,
      taxInclusive: true,
      serviceChargeRate: 0,
    });
    // 210 already includes 5% tax: 210 / 1.05 = 200, so tax = 10, total stays 210.
    expect(fixed(totals)).toEqual({
      subtotal: "210.00",
      discountAmount: "0.00",
      taxAmount: "10.00",
      serviceCharge: "0.00",
      roundOff: "0.00",
      total: "210.00",
    });
  });

  it("adds service charge on top even when tax is inclusive", () => {
    const totals = calcTotals([{ unitPrice: 210, quantity: 1 }], null, {
      taxRate: 5,
      taxInclusive: true,
      serviceChargeRate: 10,
    });
    expect(fixed(totals)).toEqual({
      subtotal: "210.00",
      discountAmount: "0.00",
      taxAmount: "10.00",
      serviceCharge: "21.00",
      roundOff: "0.00",
      total: "231.00",
    });
  });

  it("rounds a fractional raw total down when closer to the lower integer", () => {
    const totals = calcTotals([{ unitPrice: 99, quantity: 1 }], null, exclusiveSettings);
    // taxable 99, tax 4.95, raw 103.95 -> rounds to 104
    expect(fixed(totals)).toEqual({
      subtotal: "99.00",
      discountAmount: "0.00",
      taxAmount: "4.95",
      serviceCharge: "0.00",
      roundOff: "0.05",
      total: "104.00",
    });
  });

  it("sums multiple lines correctly", () => {
    const totals = calcTotals(
      [
        { unitPrice: 260, quantity: 1 },
        { unitPrice: 60, quantity: 2 },
      ],
      null,
      exclusiveSettings,
    );
    expect(totals.subtotal.toFixed(2)).toBe("380.00");
  });
});

describe("linePrice", () => {
  it("adds variant delta and modifier deltas to the base price", () => {
    const price = linePrice(380, 180, [40, 20]);
    expect(price.toFixed(2)).toBe("620.00");
  });

  it("defaults a missing variant delta to 0", () => {
    const price = linePrice(180, null, []);
    expect(price.toFixed(2)).toBe("180.00");
  });
});
