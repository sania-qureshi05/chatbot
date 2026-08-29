"use client";

import { useEffect, useRef, useState } from "react";

type OrderItem = {
  id: string;
  quantity: number;
  status: string;
  notes: string | null;
  menuItem: { name: string };
  variant: { name: string } | null;
  modifiers: { modifier: { name: string } }[];
};
export type KitchenOrder = {
  id: string;
  status: string;
  source: "POS" | "ZOMATO" | "SWIGGY";
  orderType: "DINE_IN" | "TAKEAWAY";
  notes: string | null;
  createdAt: string;
  table: { name: string } | null;
  items: OrderItem[];
};

const COLUMNS = [
  ["CONFIRMED", "New"],
  ["PREPARING", "Preparing"],
  ["READY", "Ready"],
] as const;
const CHANNEL_LABEL: Record<string, string> = { ZOMATO: "Zomato", SWIGGY: "Swiggy" };
const AGING_THRESHOLD_MINUTES = 10;
const POLL_INTERVAL_MS = 4000;
const NEXT_ITEM_STATUS: Record<string, "PREPARING" | "READY" | null> = {
  NEW: "PREPARING",
  PREPARING: "READY",
  READY: null,
};

function ago(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m`;
  return `${Math.round(minutes / 60)}h`;
}

export function KitchenBoard({ initialOrders }: { initialOrders: KitchenOrder[] }) {
  const [orders, setOrders] = useState(initialOrders);
  const [justArrived, setJustArrived] = useState<Set<string>>(new Set());
  const knownIds = useRef(new Set(initialOrders.map((o) => o.id)));

  useEffect(() => {
    const interval = setInterval(async () => {
      const res = await fetch("/api/kitchen/queue");
      if (!res.ok) return;
      const body = await res.json();
      const nextOrders: KitchenOrder[] = body.data;

      const newIds = nextOrders.map((o) => o.id).filter((id) => !knownIds.current.has(id));
      if (newIds.length > 0) {
        setJustArrived((prev) => new Set([...prev, ...newIds]));
        newIds.forEach((id) => {
          setTimeout(() => {
            setJustArrived((prev) => {
              const next = new Set(prev);
              next.delete(id);
              return next;
            });
          }, 4000);
        });
      }
      knownIds.current = new Set(nextOrders.map((o) => o.id));
      setOrders(nextOrders);
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, []);

  async function advanceItem(itemId: string, toStatus: "PREPARING" | "READY") {
    const res = await fetch(`/api/kitchen/order-items/${itemId}/status`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: toStatus }),
    });
    if (!res.ok) return;
    const { data } = await res.json();
    setOrders((current) => current.map((o) => (o.id === data.id ? data : o)));
  }

  return (
    <div className="-m-6 min-h-[calc(100vh)] p-6" style={{ background: "#0F1115", color: "#E5E7EB" }}>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Kitchen display</h1>
          <p className="text-sm text-slate-400">Polls every {POLL_INTERVAL_MS / 1000}s</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {COLUMNS.map(([status, label]) => {
          const list = orders.filter((o) => o.status === status);
          return (
            <div key={status}>
              <div className="mb-3 flex items-center justify-between px-1">
                <span className="text-lg font-semibold text-white">{label}</span>
                <span className="text-3xl font-semibold text-slate-300">{list.length}</span>
              </div>
              <div className="space-y-3">
                {list.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-500">
                    Empty
                  </div>
                )}
                {list.map((order) => {
                  const minutes = (Date.now() - new Date(order.createdAt).getTime()) / 60000;
                  const aging = minutes > AGING_THRESHOLD_MINUTES && status !== "READY";
                  const arrived = justArrived.has(order.id);
                  return (
                    <div
                      key={order.id}
                      data-testid="kitchen-order-card"
                      data-order-id={order.id}
                      className="rounded-xl p-4 transition-shadow"
                      style={{
                        background: "#1B1F27",
                        border: `2px solid ${aging ? "#EF4444" : status === "READY" ? "#22C55E" : "#2B3140"}`,
                        boxShadow: arrived ? "0 0 0 3px rgba(245,115,12,0.6)" : "none",
                      }}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-2xl font-bold text-white">
                            {order.orderType === "DINE_IN" ? (order.table?.name ?? "—") : "TA"}
                          </span>
                          {order.source !== "POS" && (
                            <span className="rounded bg-slate-700 px-1.5 py-0.5 text-xs font-semibold text-slate-200">
                              {CHANNEL_LABEL[order.source]}
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="text-xs text-slate-400">KOT {order.id.slice(-4).toUpperCase()}</div>
                          <div className={`text-sm font-medium ${aging ? "text-red-400" : "text-slate-300"}`}>
                            {ago(order.createdAt)}
                          </div>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        {order.items.map((line) => {
                          const next = NEXT_ITEM_STATUS[line.status];
                          return (
                            <button
                              key={line.id}
                              onClick={() => next && advanceItem(line.id, next)}
                              disabled={!next}
                              className="flex w-full items-start justify-between rounded-lg px-2 py-1.5 text-left hover:bg-white/5 disabled:cursor-default"
                            >
                              <div>
                                <div className="text-base">
                                  <span className="font-bold text-white">{line.quantity}×</span> {line.menuItem.name}
                                  {line.variant && (
                                    <span className="text-slate-400"> ({line.variant.name})</span>
                                  )}
                                </div>
                                {line.modifiers.length > 0 && (
                                  <div className="text-xs text-orange-300">
                                    + {line.modifiers.map((m) => m.modifier.name).join(", ")}
                                  </div>
                                )}
                                {line.notes && (
                                  <div className="text-sm font-medium text-amber-300">⚠ {line.notes}</div>
                                )}
                              </div>
                              <span className="rounded bg-slate-700 px-1.5 py-0.5 text-xs font-medium text-slate-200">
                                {line.status}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {order.notes && (
                        <div className="mt-2 text-sm text-amber-300">Order note: {order.notes}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
