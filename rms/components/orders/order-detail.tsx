"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusPill } from "@/components/status-pill";
import { BillTotals, inr } from "@/components/orders/bill-totals";

export type SerializedOrderDetail = {
  id: string;
  orderType: "DINE_IN" | "TAKEAWAY";
  source: "POS" | "ZOMATO" | "SWIGGY";
  externalOrderId: string | null;
  status: string;
  paymentStatus: string;
  subtotal: string;
  discountType: "PERCENTAGE" | "FIXED" | null;
  discountValue: string | null;
  taxAmount: string;
  serviceCharge: string;
  roundOff: string;
  total: string;
  notes: string | null;
  createdAt: string;
  table: { id: string; name: string } | null;
  items: {
    id: string;
    quantity: number;
    unitPrice: string;
    notes: string | null;
    status: string;
    menuItem: { name: string };
    variant: { name: string } | null;
    modifiers: { modifier: { name: string } }[];
  }[];
  payments: { id: string; method: string; amount: string; referenceNo: string | null }[];
};

const CHANNEL_LABEL: Record<string, string> = { ZOMATO: "Zomato", SWIGGY: "Swiggy" };
const CAN_CANCEL = new Set(["NEW", "CONFIRMED", "PREPARING", "SERVED", "HELD"]);
/** Matches rms-demo.jsx's `canPay` condition exactly: in-house orders, not already
 * paid/refunded, not cancelled. Governs both "Request bill" here and the Bill
 * screen's own guard against a stray direct visit. */
const CAN_BILL = (order: Pick<SerializedOrderDetail, "source" | "paymentStatus" | "status">) =>
  order.source === "POS" &&
  order.paymentStatus !== "PAID" &&
  order.paymentStatus !== "REFUNDED" &&
  order.status !== "CANCELLED";

/** An aggregator order that arrived with autoAcceptAggregatorOrders off waits in
 * NEW for a human accept/reject — Accept reuses the same send-to-kitchen endpoint
 * POS orders use (NEW -> CONFIRMED is the same transition either way), and Reject
 * reuses the same cancel endpoint, just labeled for this context. */
const isPendingAggregatorOrder = (order: Pick<SerializedOrderDetail, "source" | "status">) =>
  order.source !== "POS" && order.status === "NEW";

export function OrderDetailView({ order: initialOrder }: { order: SerializedOrderDetail }) {
  const router = useRouter();
  const [order, setOrder] = useState(initialOrder);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [holdOpen, setHoldOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function resume() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/orders/${order.id}/resume`, { method: "POST" });
    setBusy(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not resume the order.");
      return;
    }
    const { data } = await res.json();
    setOrder(data);
    router.refresh();
  }

  async function markServed() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/orders/${order.id}/serve`, { method: "POST" });
    setBusy(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not mark the order served.");
      return;
    }
    const { data } = await res.json();
    setOrder(data);
    // serveOrder already moves a dine-in table straight to Billing server-side, so
    // there's no separate "Request bill" click needed for the normal flow — go
    // straight to the bill screen.
    if (data.orderType === "DINE_IN" && data.table) {
      router.push(`/orders/${data.id}/payment`);
      return;
    }
    router.refresh();
  }

  async function acceptOrder() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/orders/${order.id}/send-to-kitchen`, { method: "POST" });
    setBusy(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not accept the order.");
      return;
    }
    const { data } = await res.json();
    setOrder(data);
    router.refresh();
  }

  async function requestBill() {
    setBusy(true);
    setError(null);
    if (order.table) {
      const tableRes = await fetch(`/api/tables/${order.table.id}/status`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "BILLING" }),
      });
      if (!tableRes.ok) {
        setBusy(false);
        setError((await tableRes.json())?.error?.message ?? "Could not move the table to Billing.");
        return;
      }
    }
    setBusy(false);
    router.push(`/orders/${order.id}/payment`);
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <StatusPill status={order.status} />
        <StatusPill status={order.paymentStatus} />
        {order.source !== "POS" && (
          <span className="rounded px-1.5 py-0.5 text-xs font-semibold">{CHANNEL_LABEL[order.source]}</span>
        )}
        <span className="text-muted-foreground">
          {order.orderType === "DINE_IN" ? (order.table?.name ?? "—") : "Takeaway"} ·{" "}
          {new Date(order.createdAt).toLocaleString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            day: "numeric",
            month: "short",
          })}
        </span>
        {order.externalOrderId && (
          <span className="font-mono text-xs text-muted-foreground">{order.externalOrderId}</span>
        )}
      </div>

      {error && <p className="mb-3 text-sm text-destructive">{error}</p>}

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <div className="mb-2 text-xs font-medium text-muted-foreground">Items</div>
          {order.items.map((line) => (
            <div key={line.id} className="flex justify-between border-b py-1.5 text-sm last:border-0">
              <div>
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
                {line.notes && <div className="text-xs text-amber-700">&ldquo;{line.notes}&rdquo;</div>}
              </div>
              <div className="flex items-center gap-2">
                <StatusPill status={line.status} small />
                <span>{inr(Number(line.unitPrice) * line.quantity)}</span>
              </div>
            </div>
          ))}
          {order.notes && <div className="mt-2 text-xs text-muted-foreground">Note: {order.notes}</div>}

          <div className="mt-3">
            <BillTotals order={order} />
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <div className="mb-2 text-xs font-medium text-muted-foreground">Status</div>
            <div className="flex flex-wrap gap-2">
              {isPendingAggregatorOrder(order) ? (
                <>
                  <Button size="sm" disabled={busy} onClick={acceptOrder}>
                    Accept order
                  </Button>
                  <Button size="sm" variant="destructive" disabled={busy} onClick={() => setRejectOpen(true)}>
                    Reject order
                  </Button>
                </>
              ) : (
                <>
                  {order.status === "HELD" && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={resume}>
                      Resume order
                    </Button>
                  )}
                  {order.status === "READY" && (
                    <Button size="sm" disabled={busy} onClick={markServed}>
                      Mark served
                    </Button>
                  )}
                  {order.status === "CONFIRMED" && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => setHoldOpen(true)}>
                      Hold order
                    </Button>
                  )}
                  {CAN_CANCEL.has(order.status) && (
                    <Button size="sm" variant="destructive" disabled={busy} onClick={() => setCancelOpen(true)}>
                      Cancel order
                    </Button>
                  )}
                  {CAN_BILL(order) && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={requestBill}>
                      Request bill
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-medium text-muted-foreground">Payments</div>
            {order.payments.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No payments recorded yet — use Request bill to record one.
              </p>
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
          </div>
        </div>
      </div>

      {cancelOpen && (
        <ReasonDialog
          title="Cancel order"
          confirmLabel="Confirm cancellation"
          destructive
          onClose={() => setCancelOpen(false)}
          onConfirm={async (reason) => {
            setBusy(true);
            setError(null);
            const res = await fetch(`/api/orders/${order.id}/cancel`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ reason }),
            });
            setBusy(false);
            if (!res.ok) {
              setError((await res.json())?.error?.message ?? "Could not cancel the order.");
              return;
            }
            const { data } = await res.json();
            setOrder(data);
            setCancelOpen(false);
            router.refresh();
          }}
        />
      )}

      {rejectOpen && (
        <ReasonDialog
          title="Reject order"
          confirmLabel="Confirm rejection"
          destructive
          onClose={() => setRejectOpen(false)}
          onConfirm={async (reason) => {
            setBusy(true);
            setError(null);
            const res = await fetch(`/api/orders/${order.id}/cancel`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ reason }),
            });
            setBusy(false);
            if (!res.ok) {
              setError((await res.json())?.error?.message ?? "Could not reject the order.");
              return;
            }
            const { data } = await res.json();
            setOrder(data);
            setRejectOpen(false);
            router.refresh();
          }}
        />
      )}

      {holdOpen && (
        <ReasonDialog
          title="Hold order"
          confirmLabel="Confirm hold"
          onClose={() => setHoldOpen(false)}
          onConfirm={async (reason) => {
            setBusy(true);
            setError(null);
            const res = await fetch(`/api/orders/${order.id}/hold`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ reason }),
            });
            setBusy(false);
            if (!res.ok) {
              setError((await res.json())?.error?.message ?? "Could not hold the order.");
              return;
            }
            const { data } = await res.json();
            setOrder(data);
            setHoldOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function ReasonDialog({
  title,
  confirmLabel,
  destructive,
  onClose,
  onConfirm,
}: {
  title: string;
  confirmLabel: string;
  destructive?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="reason">Reason (required, audit-logged)</Label>
            <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <Button
            className="w-full"
            variant={destructive ? "destructive" : "default"}
            disabled={reason.trim().length < 3}
            onClick={() => onConfirm(reason.trim())}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
