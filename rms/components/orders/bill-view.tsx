"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusPill } from "@/components/status-pill";
import { BillTotals, inr, type BillableOrder } from "@/components/orders/bill-totals";
import { DiscountModal, type Discount } from "@/components/orders/discount-modal";

type PaymentMethod = "CASH" | "CARD" | "UPI" | "OTHER";

export type SerializedBillOrder = BillableOrder & {
  id: string;
  orderType: "DINE_IN" | "TAKEAWAY";
  source: "POS" | "ZOMATO" | "SWIGGY";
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
  payments: { id: string; method: string; amount: string; referenceNo: string | null }[];
};

const METHODS: PaymentMethod[] = ["CASH", "CARD", "UPI", "OTHER"];

/** Matches rms-demo.jsx's canPay exactly. */
function canPay(order: SerializedBillOrder) {
  return (
    order.source === "POS" &&
    order.paymentStatus !== "PAID" &&
    order.paymentStatus !== "REFUNDED" &&
    order.status !== "CANCELLED"
  );
}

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
  const [refundOpen, setRefundOpen] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [amount, setAmount] = useState(0);
  const [referenceNo, setReferenceNo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const paid = order.payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const due = Math.max(0, Number(order.total) - paid);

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

  async function recordPayment() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/orders/${order.id}/payments`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method, amount, referenceNo: referenceNo || undefined }),
    });
    setBusy(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not record the payment.");
      return;
    }
    const { data } = await res.json();
    setOrder(data);
    setAmount(0);
    setReferenceNo("");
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
        {order.paymentStatus === "PAID" && (
          <Link href={`/orders/${order.id}/receipt`} className="ml-auto text-sm underline">
            View receipt
          </Link>
        )}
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

        {canPay(order) && (
          <div className="mt-3">
            <Button variant="outline" size="sm" onClick={() => setDiscountOpen(true)}>
              Edit discount
            </Button>
          </div>
        )}
      </div>

      <div className="mt-4 rounded-lg border p-4">
        <div className="mb-2 text-xs font-medium text-muted-foreground">Payments</div>
        {order.payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
        ) : (
          order.payments.map((p) => (
            <div key={p.id} className="flex justify-between border-b py-1 text-sm last:border-0">
              <span>
                {p.method}
                {p.referenceNo ? ` · ${p.referenceNo}` : ""}
              </span>
              <span className={Number(p.amount) < 0 ? "text-destructive" : ""}>{inr(p.amount)}</span>
            </div>
          ))
        )}
        <div className="flex justify-between border-t pt-1 text-sm font-medium">
          <span>Due</span>
          <span>{inr(due)}</span>
        </div>

        {canPay(order) && (
          <div className="mt-3 space-y-2 rounded-lg bg-muted/40 p-3">
            <div className="grid grid-cols-3 gap-2">
              <Select value={method} onValueChange={(v) => v && setMethod(v as PaymentMethod)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                placeholder="Amount"
                value={amount || ""}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
              <Input
                placeholder="Ref no."
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setAmount(due)}>
                Full ({inr(due)})
              </Button>
              <Button size="sm" variant="outline" onClick={() => setAmount(Math.round((due / 2) * 100) / 100)}>
                Half (split)
              </Button>
              <Button size="sm" className="ml-auto" disabled={busy || amount <= 0} onClick={recordPayment}>
                Record payment
              </Button>
            </div>
          </div>
        )}

        {order.paymentStatus === "PAID" && order.status !== "CANCELLED" && (
          <div className="mt-3">
            <Button size="sm" variant="ghost" onClick={() => setRefundOpen(true)}>
              Issue refund
            </Button>
          </div>
        )}
      </div>

      {discountOpen && (
        <DiscountModal
          cashierCapPercent={cashierCapPercent}
          discount={currentDiscount}
          onClose={() => setDiscountOpen(false)}
          onApply={applyDiscount}
        />
      )}

      {refundOpen && (
        <RefundDialog
          maxAmount={paid}
          onClose={() => setRefundOpen(false)}
          onConfirm={async (refundMethod, refundAmount, reason) => {
            setBusy(true);
            setError(null);
            const res = await fetch(`/api/orders/${order.id}/refund`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ method: refundMethod, amount: refundAmount, reason }),
            });
            setBusy(false);
            if (!res.ok) {
              setError((await res.json())?.error?.message ?? "Could not record the refund.");
              return;
            }
            const { data } = await res.json();
            setOrder(data);
            setRefundOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function RefundDialog({
  maxAmount,
  onClose,
  onConfirm,
}: {
  maxAmount: number;
  onClose: () => void;
  onConfirm: (method: PaymentMethod, amount: number, reason: string) => void;
}) {
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [amount, setAmount] = useState(maxAmount);
  const [reason, setReason] = useState("");

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refund</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Method</Label>
              <Select value={method} onValueChange={(v) => v && setMethod(v as PaymentMethod)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="refund-amount">Amount</Label>
              <Input
                id="refund-amount"
                type="number"
                value={amount || ""}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="refund-reason">Reason (required, audit-logged)</Label>
            <Input id="refund-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <Button
            variant="destructive"
            className="w-full"
            disabled={!amount || amount > maxAmount || reason.trim().length < 3}
            onClick={() => onConfirm(method, amount, reason.trim())}
          >
            Confirm refund
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
