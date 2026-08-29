import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { StatusPill } from "@/components/status-pill";
import { requireCurrentUser } from "@/lib/auth/currentUser";
import { getDashboardSummary } from "@/lib/services/dashboard";

const inr = (v: string | number) =>
  `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const RANGES = [
  [1, "Today"],
  [7, "Last 7 days"],
  [14, "Last 14 days"],
] as const;

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-foreground">{value}</div>
      {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
    </Card>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const user = await requireCurrentUser();
  const { days: daysParam } = await searchParams;
  const days = daysParam && [1, 7, 14].includes(Number(daysParam)) ? Number(daysParam) : 7;
  const summary = await getDashboardSummary(user.restaurantId, days);
  const maxTrend = Math.max(...summary.salesTrend.map((d) => Number(d.amount)), 1);
  const nothingToShow =
    summary.sales.orderCount === 0 && summary.tables.total === 0 && summary.lowStock.length === 0;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        sub={new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
        right={
          <div className="flex overflow-hidden rounded-lg border text-sm">
            {RANGES.map(([value, label]) => (
              <Link
                key={value}
                href={`/dashboard?days=${value}`}
                className={`px-3 py-1.5 ${days === value ? "bg-primary text-primary-foreground" : "bg-background"}`}
              >
                {label}
              </Link>
            ))}
          </div>
        }
      />

      {nothingToShow ? (
        <Card className="p-8 text-center">
          <p className="text-sm text-muted-foreground">
            No activity yet. Set up your{" "}
            <Link href="/menu" className="underline">
              menu
            </Link>{" "}
            and{" "}
            <Link href="/tables" className="underline">
              tables
            </Link>{" "}
            to get started.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kpi label="Sales" value={inr(summary.sales.revenue)} sub={`${summary.sales.orderCount} completed orders`} />
            <Kpi label="Avg order value" value={inr(summary.sales.avgOrderValue)} />
            <Kpi
              label="Active orders"
              value={String(summary.kitchen.activeOrders)}
              sub={`${summary.kitchen.inKitchen} in kitchen`}
            />
            <Kpi
              label="Tables"
              value={`${summary.tables.occupied} / ${summary.tables.total}`}
              sub={`${summary.tables.available} free · ${summary.tables.billing} billing`}
            />
            <Kpi
              label="Low stock"
              value={String(summary.lowStock.length)}
              sub={summary.lowStock.length ? "needs reorder" : "all good"}
            />
          </div>

          <div className="mb-4 mt-4 grid gap-4 lg:grid-cols-3">
            <Card className="p-4 lg:col-span-2">
              <div className="mb-3 text-sm font-medium">Sales trend</div>
              <div className="flex h-40 items-end gap-1.5">
                {summary.salesTrend.map((d, i) => (
                  <div key={i} className="flex flex-1 flex-col items-center gap-1">
                    <div
                      className="w-full min-h-[2px] rounded-t"
                      style={{
                        height: `${(Number(d.amount) / maxTrend) * 100}%`,
                        background: i === summary.salesTrend.length - 1 ? "var(--primary)" : "#FDBA74",
                      }}
                      title={inr(d.amount)}
                    />
                    <div className="text-[10px] text-muted-foreground">{d.label}</div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-4 border-t pt-3 text-xs text-muted-foreground">
                {summary.bySource.map((b) => (
                  <div key={b.source} className="flex items-center gap-1.5">
                    <span className="font-medium">{b.source === "POS" ? "In-house" : b.source}</span>
                    <span>
                      {b.count} orders · {inr(b.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
            <Card className="p-4">
              <div className="mb-3 text-sm font-medium">Top selling items</div>
              {summary.topItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">No sales in range.</p>
              ) : (
                summary.topItems.map((t, i) => (
                  <div key={t.name} className="flex items-center justify-between border-b py-1.5 text-sm last:border-0">
                    <div className="truncate">
                      <span className="mr-2 text-muted-foreground">{i + 1}</span>
                      {t.name}
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-medium">{inr(t.revenue)}</div>
                      <div className="text-xs text-muted-foreground">{t.qty} sold</div>
                    </div>
                  </div>
                ))
              )}
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
              <div className="mb-3 text-sm font-medium">Alerts</div>
              {summary.lowStock.length === 0 && summary.agingOrders.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing needs attention.</p>
              ) : (
                <div className="space-y-2">
                  {summary.lowStock.map((i) => (
                    <Link
                      key={i.id}
                      href="/inventory/ingredients"
                      className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm hover:bg-destructive/20"
                    >
                      <span className="flex-1">
                        <b>{i.name}</b> low — {i.currentStock}
                        {i.unit} left (reorder at {i.reorderThreshold}
                        {i.unit})
                      </span>
                    </Link>
                  ))}
                  {summary.agingOrders.map((o) => (
                    <Link
                      key={o.id}
                      href={`/orders/${o.id}`}
                      className="flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm hover:bg-amber-500/20"
                    >
                      <span className="flex-1">
                        Order {o.id.slice(-4).toUpperCase()} has been in the kitchen a while
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
            <Card className="p-4">
              <div className="mb-3 text-sm font-medium">Live orders</div>
              {summary.liveOrders.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-4 text-sm text-muted-foreground">
                  <span>No active orders.</span>
                  <Link href="/pos" className="text-primary underline">
                    New order
                  </Link>
                </div>
              ) : (
                summary.liveOrders.map((o) => (
                  <Link
                    key={o.id}
                    href={`/orders/${o.id}`}
                    className="flex items-center gap-2 border-b py-2 text-sm last:border-0 hover:bg-muted/30"
                  >
                    <span className="w-14 font-medium">{o.table ? o.table.name : "TA"}</span>
                    <span className="flex-1 truncate text-muted-foreground">
                      {o.items.map((i) => `${i.quantity}× ${i.menuItem.name}`).join(", ")}
                    </span>
                    <StatusPill status={o.status} small />
                  </Link>
                ))
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
