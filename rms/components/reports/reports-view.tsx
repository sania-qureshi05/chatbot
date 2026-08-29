"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const inr = (v: string | number) =>
  `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type SalesReport = {
  orderCount: number;
  revenue: string;
  taxCollected: string;
  discountTotal: string;
  avgOrderValue: string;
  byPaymentMethod: { method: string; amount: string }[];
  byOrderType: { label: string; count: number; amount: string }[];
  byChannel: { source: string; count: number; amount: string }[];
};
type MenuRow = { name: string; qty: number; revenue: string; sharePercent: string };
type InventoryRow = {
  id: string;
  name: string;
  unit: string;
  currentStock: string;
  consumed: string;
  wastage: string;
  purchased: string;
  value: string;
};
type PnlReport = {
  revenue: string;
  foodCost: string;
  foodCostPercent: string;
  expenseTotal: string;
  grossProfit: string;
  expenses: { id: string; category: string; amount: string; note: string | null; expenseDate: string }[];
};

const TABS = [
  ["sales", "Sales"],
  ["menu", "Menu performance"],
  ["inventory", "Inventory"],
  ["pnl", "Expenses & P&L"],
] as const;
const CHANNEL_LABEL: Record<string, string> = { POS: "In-house", ZOMATO: "Zomato", SWIGGY: "Swiggy" };

export function ReportsView() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("sales");
  const [days, setDays] = useState(7);
  const [sales, setSales] = useState<SalesReport | null>(null);
  const [menu, setMenu] = useState<MenuRow[] | null>(null);
  const [inventory, setInventory] = useState<InventoryRow[] | null>(null);
  const [pnl, setPnl] = useState<PnlReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`/api/reports/sales?days=${days}`).then((r) => r.json()),
      fetch(`/api/reports/menu-performance?days=${days}`).then((r) => r.json()),
      fetch(`/api/reports/inventory?days=${days}`).then((r) => r.json()),
      fetch(`/api/reports/pnl?days=${days}`).then((r) => r.json()),
    ]).then(([s, m, i, p]) => {
      if (cancelled) return;
      setSales(s.data);
      setMenu(m.data);
      setInventory(i.data);
      setPnl(p.data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [days]);

  function exportMenuCsv() {
    if (!menu) return;
    const csv = ["item,qty,revenue", ...menu.map((m) => `${m.name},${m.qty},${m.revenue}`)].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "menu-performance.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              tab === key ? "border-transparent bg-primary text-primary-foreground" : "bg-background"
            }`}
          >
            {label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <Select value={String(days)} onValueChange={(v) => v && setDays(Number(v))}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Today</SelectItem>
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="14">Last 14 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
            </SelectContent>
          </Select>
          {tab === "menu" && (
            <Button size="sm" variant="outline" onClick={exportMenuCsv} disabled={!menu}>
              Export CSV
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          {tab === "sales" && sales && <SalesTab sales={sales} />}
          {tab === "menu" && menu && <MenuTab rows={menu} />}
          {tab === "inventory" && inventory && <InventoryTab rows={inventory} />}
          {tab === "pnl" && pnl && <PnlTab pnl={pnl} />}
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
    </Card>
  );
}

function SalesTab({ sales }: { sales: SalesReport }) {
  return (
    <div>
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Revenue" value={inr(sales.revenue)} />
        <Kpi label="Orders" value={String(sales.orderCount)} />
        <Kpi label="Avg order value" value={inr(sales.avgOrderValue)} />
        <Kpi label="GST collected" value={inr(sales.taxCollected)} sub={`discounts ${inr(sales.discountTotal)}`} />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-4">
          <div className="mb-2 text-sm font-medium">By payment method</div>
          {sales.byPaymentMethod.map((b) => (
            <div key={b.method} className="flex justify-between py-1 text-sm">
              <span>{b.method}</span>
              <b>{inr(b.amount)}</b>
            </div>
          ))}
        </Card>
        <Card className="p-4">
          <div className="mb-2 text-sm font-medium">By order type (in-house)</div>
          {sales.byOrderType.map((b) => (
            <div key={b.label} className="flex justify-between py-1 text-sm">
              <span>
                {b.label} <span className="text-muted-foreground">({b.count})</span>
              </span>
              <b>{inr(b.amount)}</b>
            </div>
          ))}
        </Card>
        <Card className="p-4">
          <div className="mb-2 text-sm font-medium">By channel</div>
          {sales.byChannel.map((b) => (
            <div key={b.source} className="flex justify-between py-1 text-sm">
              <span>
                {CHANNEL_LABEL[b.source]} <span className="text-muted-foreground">({b.count})</span>
              </span>
              <b>{inr(b.amount)}</b>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

function MenuTab({ rows }: { rows: MenuRow[] }) {
  const maxRevenue = Math.max(...rows.map((r) => Number(r.revenue)), 1);
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 font-medium">#</th>
            <th className="px-4 py-2.5 font-medium">Item</th>
            <th className="px-4 py-2.5 font-medium">Qty sold</th>
            <th className="px-4 py-2.5 font-medium">Revenue</th>
            <th className="px-4 py-2.5 font-medium">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                No completed orders in this range.
              </td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr key={r.name} className="border-b last:border-0">
                <td className="px-4 py-2.5 text-muted-foreground">{i + 1}</td>
                <td className="px-4 py-2.5 font-medium">{r.name}</td>
                <td className="px-4 py-2.5">{r.qty}</td>
                <td className="px-4 py-2.5">{inr(r.revenue)}</td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-32 rounded bg-primary/20">
                      <div
                        className="h-2 rounded bg-primary"
                        style={{ width: `${(Number(r.revenue) / maxRevenue) * 100}%` }}
                      />
                    </div>
                    <span className="text-xs text-muted-foreground">{r.sharePercent}%</span>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function InventoryTab({ rows }: { rows: InventoryRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 font-medium">Ingredient</th>
            <th className="px-4 py-2.5 font-medium">Current</th>
            <th className="px-4 py-2.5 font-medium">Consumed</th>
            <th className="px-4 py-2.5 font-medium">Wastage</th>
            <th className="px-4 py-2.5 font-medium">Purchased</th>
            <th className="px-4 py-2.5 font-medium">Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b last:border-0">
              <td className="px-4 py-2.5 font-medium">{r.name}</td>
              <td className="px-4 py-2.5">
                {r.currentStock} {r.unit}
              </td>
              <td className="px-4 py-2.5">{r.consumed}</td>
              <td className="px-4 py-2.5">{r.wastage}</td>
              <td className="px-4 py-2.5">{r.purchased}</td>
              <td className="px-4 py-2.5">{inr(r.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PnlTab({ pnl }: { pnl: PnlReport }) {
  return (
    <div>
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Revenue" value={inr(pnl.revenue)} />
        <Kpi label="Food cost (recipe-based)" value={inr(pnl.foodCost)} sub={`${pnl.foodCostPercent}% of revenue`} />
        <Kpi label="Expenses" value={inr(pnl.expenseTotal)} />
        <Kpi label="Gross profit" value={inr(pnl.grossProfit)} sub="revenue − food cost − expenses" />
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Date</th>
              <th className="px-4 py-2.5 font-medium">Category</th>
              <th className="px-4 py-2.5 font-medium">Note</th>
              <th className="px-4 py-2.5 font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {pnl.expenses.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                  No expenses in this range.
                </td>
              </tr>
            ) : (
              pnl.expenses.map((e) => (
                <tr key={e.id} className="border-b last:border-0">
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">
                    {new Date(e.expenseDate).toLocaleDateString("en-IN")}
                  </td>
                  <td className="px-4 py-2.5">{e.category}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{e.note ?? "—"}</td>
                  <td className="px-4 py-2.5 font-medium">{inr(e.amount)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
