"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { StatusPill } from "@/components/status-pill";

export type SerializedOrder = {
  id: string;
  orderType: "DINE_IN" | "TAKEAWAY";
  source: "POS" | "ZOMATO" | "SWIGGY";
  externalOrderId: string | null;
  status: string;
  paymentStatus: string;
  total: string;
  createdAt: string;
  table: { name: string } | null;
  items: { quantity: number; menuItem: { name: string } }[];
  payments: { id: string; method: string; amount: string }[];
};
export type PaymentModeTotal = { method: string; amount: string; count: number };

const STATUS_CHIPS = ["ALL", "ACTIVE", "COMPLETED", "CANCELLED"] as const;
const CHANNEL_CHIPS = [
  ["ALL", "All channels"],
  ["POS", "In-house"],
  ["ZOMATO", "Zomato"],
  ["SWIGGY", "Swiggy"],
] as const;
const PAYMENT_CHIPS = [
  ["ALL", "Any mode"],
  ["CASH", "Cash"],
  ["CARD", "Card"],
  ["UPI", "UPI"],
  ["OTHER", "Online"],
  ["UNPAID", "Unpaid"],
] as const;

const CHANNEL_LABEL: Record<string, string> = { ZOMATO: "Zomato", SWIGGY: "Swiggy" };
const PM_COLOR: Record<string, { bg: string; fg: string }> = {
  CASH: { bg: "#DCFCE7", fg: "#166534" },
  CARD: { bg: "#DBEAFE", fg: "#1E40AF" },
  UPI: { bg: "#F3E8FF", fg: "#6B21A8" },
  OTHER: { bg: "#E2E8F0", fg: "#334155" },
};

const inr = (v: string) => `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function OrdersTable({
  initialOrders,
  initialPaymentModeTotals,
}: {
  initialOrders: SerializedOrder[];
  initialPaymentModeTotals: PaymentModeTotal[];
}) {
  const router = useRouter();
  const [status, setStatus] = useState<(typeof STATUS_CHIPS)[number]>("ALL");
  const [channel, setChannel] = useState<(typeof CHANNEL_CHIPS)[number][0]>("ALL");
  const [paymentMode, setPaymentMode] = useState<(typeof PAYMENT_CHIPS)[number][0]>("ALL");
  const [orders, setOrders] = useState(initialOrders);
  const [paymentModeTotals, setPaymentModeTotals] = useState(initialPaymentModeTotals);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(
    async (next: { status?: string; channel?: string; paymentMode?: string } = {}) => {
      const s = next.status ?? status;
      const c = next.channel ?? channel;
      const p = next.paymentMode ?? paymentMode;

      setLoading(true);
      const params = new URLSearchParams();
      if (s !== "ALL") params.set("status", s);
      if (c !== "ALL") params.set("source", c);
      if (p !== "ALL") params.set("paymentMethod", p);
      const res = await fetch(`/api/orders?${params.toString()}`);
      setLoading(false);
      if (!res.ok) return;
      const body = await res.json();
      setOrders(body.data);
      setPaymentModeTotals(body.paymentModeTotals);
    },
    [status, channel, paymentMode],
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {STATUS_CHIPS.map((s) => (
          <Chip key={s} active={status === s} onClick={() => { setStatus(s); refresh({ status: s }); }}>
            {s === "ALL" ? "All" : s.charAt(0) + s.slice(1).toLowerCase()}
          </Chip>
        ))}
        <span className="mx-1 text-muted-foreground">|</span>
        {CHANNEL_CHIPS.map(([key, label]) => (
          <Chip
            key={key}
            active={channel === key}
            onClick={() => { setChannel(key); refresh({ channel: key }); }}
          >
            {label}
          </Chip>
        ))}
        <span className="mx-1 text-muted-foreground">|</span>
        {PAYMENT_CHIPS.map(([key, label]) => (
          <Chip
            key={key}
            active={paymentMode === key}
            onClick={() => { setPaymentMode(key); refresh({ paymentMode: key }); }}
          >
            {label}
          </Chip>
        ))}
      </div>

      {paymentModeTotals.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
          {paymentModeTotals.map((t) => (
            <span key={t.method} className="flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ background: PM_COLOR[t.method]?.fg ?? "#334155" }}
              />
              {t.method === "OTHER" ? "Online" : t.method} {inr(t.amount)} ({t.count})
            </span>
          ))}
          <span className="ml-auto">{orders.length} orders</span>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Order</th>
              <th className="px-3 py-2 font-medium">When</th>
              <th className="px-3 py-2 font-medium">Table / type</th>
              <th className="px-3 py-2 font-medium">Channel</th>
              <th className="px-3 py-2 font-medium">Items</th>
              <th className="px-3 py-2 font-medium">Total</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Payment</th>
              <th className="px-3 py-2 font-medium">Paid via</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">
                  {loading ? "Loading…" : "No orders match these filters."}
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr
                  key={o.id}
                  data-testid="order-row"
                  data-order-id={o.id}
                  onClick={() => router.push(`/orders/${o.id}`)}
                  className="cursor-pointer border-b last:border-0 hover:bg-muted/30"
                >
                  <td className="px-3 py-2 font-mono text-xs underline">{o.id.slice(-6).toUpperCase()}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                    {new Date(o.createdAt).toLocaleString("en-IN", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                  <td className="px-3 py-2">
                    {o.orderType === "DINE_IN" ? (o.table?.name ?? "—") : "Takeaway"}
                  </td>
                  <td className="px-3 py-2">
                    {o.source === "POS" ? (
                      <span className="text-xs text-muted-foreground">In-house</span>
                    ) : (
                      <span className="text-xs font-semibold">{CHANNEL_LABEL[o.source]}</span>
                    )}
                  </td>
                  <td className="max-w-[220px] truncate px-3 py-2 text-xs text-muted-foreground">
                    {o.items.map((i) => `${i.quantity}× ${i.menuItem.name}`).join(", ")}
                  </td>
                  <td className="px-3 py-2 font-medium">{inr(o.total)}</td>
                  <td className="px-3 py-2">
                    <StatusPill status={o.status} small />
                  </td>
                  <td className="px-3 py-2">
                    <StatusPill status={o.paymentStatus} small />
                  </td>
                  <td className="px-3 py-2">
                    <PayMode order={o} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-sm ${
        active ? "border-transparent bg-foreground text-background" : "bg-background"
      }`}
    >
      {children}
    </button>
  );
}

function PayMode({ order }: { order: SerializedOrder }) {
  const paid = order.payments.filter((p) => Number(p.amount) > 0);
  if (paid.length === 0) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {paid.map((p) => (
        <span
          key={p.id}
          className="inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium"
          style={PM_COLOR[p.method] ? { background: PM_COLOR[p.method].bg, color: PM_COLOR[p.method].fg } : {}}
        >
          {p.method === "OTHER" ? "Online" : p.method}
          {paid.length > 1 ? ` ${inr(p.amount)}` : ""}
        </span>
      ))}
    </div>
  );
}
