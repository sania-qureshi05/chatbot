"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/status-pill";
import { BillTotals, inr, type BillableOrder } from "@/components/orders/bill-totals";
import { DiscountModal, type Discount } from "@/components/orders/discount-modal";

export type SerializedBillOrder = BillableOrder & {
  id: string;
  orderType: "DINE_IN" | "TAKEAWAY";
  status: string;
  paymentStatus: string;
  table: { id: string; name: string } | null;
  items: {
    id: string;
    quantity: number;
    unitPrice: string;
    menuItem: { name: string };
    variant: { name: string } | null;
    modifiers: { modifier: { name: string } }[];
  }[];
};

export function BillView({
  order: initialOrder,
  cashierCapPercent,
}: {
  order: SerializedBillOrder;
  cashierCapPercent: number;
}) {
  const router = useRouter();
  const [order, setOrder] = useState(initialOrder);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentDiscount: Discount | null = order.discountType
    ? { type: order.discountType, value: Number(order.discountValue) }
    : null;

  async function applyDiscount(discount: Discount | null) {
    setError(null);
    const res = await fetch(`/api/orders/${order.id}/discount`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        discountType: discount?.type ?? null,
        discountValue: discount?.value ?? null,
        reason: discount?.reason,
      }),
    });
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not update the discount.");
      return;
    }
    const { data } = await res.json();
    setOrder(data);
    setDiscountOpen(false);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-4 flex items-center gap-2 text-sm">
        <StatusPill status={order.status} />
        <StatusPill status={order.paymentStatus} />
        <span className="text-muted-foreground">
          {order.orderType === "DINE_IN" ? (order.table?.name ?? "—") : "Takeaway"}
        </span>
      </div>

      {error && <p className="mb-3 text-sm text-destructive">{error}</p>}

      <div className="rounded-lg border p-4">
        <div className="mb-2 text-xs font-medium text-muted-foreground">Items</div>
        {order.items.map((line) => (
          <div key={line.id} className="flex justify-between border-b py-1.5 text-sm last:border-0">
            <div>
              {line.quantity}× {line.menuItem.name}
              {line.variant && <span className="text-muted-foreground"> · {line.variant.name}</span>}
              {line.modifiers.length > 0 && (
                <span className="text-muted-foreground">
                  {" "}
                  + {line.modifiers.map((m) => m.modifier.name).join(", ")}
                </span>
              )}
            </div>
            <span>{inr(Number(line.unitPrice) * line.quantity)}</span>
          </div>
        ))}

        <div className="mt-3">
          <BillTotals order={order} />
        </div>

        <div className="mt-3">
          <Button variant="outline" size="sm" onClick={() => setDiscountOpen(true)}>
            Edit discount
          </Button>
        </div>
      </div>

      <p className="mt-4 text-sm text-muted-foreground">
        Bill reviewed. Payment recording arrives in Milestone 11.
      </p>

      {discountOpen && (
        <DiscountModal
          cashierCapPercent={cashierCapPercent}
          discount={currentDiscount}
          onClose={() => setDiscountOpen(false)}
          onApply={applyDiscount}
        />
      )}
    </div>
  );
}
