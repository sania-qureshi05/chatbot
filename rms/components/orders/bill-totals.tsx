export type BillableOrder = {
  subtotal: string;
  discountType: "PERCENTAGE" | "FIXED" | null;
  discountValue: string | null;
  taxAmount: string;
  serviceCharge: string;
  roundOff: string;
  total: string;
};

export const inr = (v: string | number) =>
  `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Mirrors lib/services/billing.ts's calcTotals discount-amount step with plain
 * numbers, purely for display — the order's own stored totals (already computed
 * server-side in Decimal) are what's authoritative; this just re-derives the one
 * intermediate figure (discountAmount) that isn't itself a persisted column. */
export function computeDiscountAmount(order: Pick<BillableOrder, "subtotal" | "discountType" | "discountValue">) {
  const subtotal = Number(order.subtotal);
  if (order.discountType === "PERCENTAGE") {
    return Math.min((subtotal * Number(order.discountValue ?? 0)) / 100, subtotal);
  }
  if (order.discountType === "FIXED") {
    return Math.min(Number(order.discountValue ?? 0), subtotal);
  }
  return 0;
}

/** Shared subtotal/discount/tax/service-charge/round-off/total breakdown — used by
 * both Order Detail and the Bill screen (M10) so the two never show different math
 * for the same order. */
export function BillTotals({ order }: { order: BillableOrder }) {
  const discountAmount = computeDiscountAmount(order);
  return (
    <div className="space-y-1 text-sm">
      <Row k="Subtotal" v={inr(order.subtotal)} />
      {discountAmount > 0 && <Row k="Discount" v={`−${inr(discountAmount)}`} />}
      <Row k="GST" v={inr(order.taxAmount)} />
      {Number(order.serviceCharge) > 0 && <Row k="Service charge" v={inr(order.serviceCharge)} />}
      <Row k="Round off" v={inr(order.roundOff)} />
      <div className="flex justify-between border-t pt-1 text-base font-semibold">
        <span>Total</span>
        <span>{inr(order.total)}</span>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{k}</span>
      <span>{v}</span>
    </div>
  );
}
