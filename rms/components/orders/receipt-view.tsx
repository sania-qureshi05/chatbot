"use client";

import { Button } from "@/components/ui/button";
import { BillTotals, inr, type BillableOrder } from "@/components/orders/bill-totals";

export type SerializedReceiptOrder = BillableOrder & {
  id: string;
  orderType: "DINE_IN" | "TAKEAWAY";
  createdAt: string;
  table: { name: string } | null;
  items: {
    id: string;
    quantity: number;
    unitPrice: string;
    menuItem: { name: string };
    variant: { name: string } | null;
    modifiers: { modifier: { name: string } }[];
  }[];
  payments: { id: string; method: string; amount: string; referenceNo: string | null }[];
};

export function ReceiptView({
  order,
  restaurantName,
}: {
  order: SerializedReceiptOrder;
  restaurantName: string;
}) {
  return (
    <div className="mx-auto max-w-sm">
      <div className="mb-3 flex justify-end print:hidden">
        <Button size="sm" onClick={() => window.print()}>
          Print
        </Button>
      </div>
      <div className="rounded-lg border p-5 font-mono text-sm">
        <div className="text-center">
          <div className="font-semibold">{restaurantName}</div>
          <div className="text-xs text-muted-foreground">
            {order.orderType === "DINE_IN" ? (order.table?.name ?? "—") : "Takeaway"} · Order{" "}
            {order.id.slice(-6).toUpperCase()}
          </div>
          <div className="text-xs text-muted-foreground">
            {new Date(order.createdAt).toLocaleString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </div>
        </div>

        <div className="my-3 border-t border-dashed" />

        {order.items.map((line) => (
          <div key={line.id} className="flex justify-between py-0.5">
            <span>
              {line.quantity}× {line.menuItem.name}
              {line.variant ? ` (${line.variant.name})` : ""}
            </span>
            <span>{inr(Number(line.unitPrice) * line.quantity)}</span>
          </div>
        ))}

        <div className="my-3 border-t border-dashed" />
        <BillTotals order={order} />
        <div className="my-3 border-t border-dashed" />

        {order.payments.map((p) => (
          <div key={p.id} className="flex justify-between py-0.5">
            <span>Paid via {p.method}</span>
            <span>{inr(p.amount)}</span>
          </div>
        ))}

        <div className="mt-4 text-center text-xs text-muted-foreground">Thank you!</div>
      </div>
    </div>
  );
}
