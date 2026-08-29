import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { getDashboardSummary } from "@/lib/services/dashboard";

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold text-foreground">{value}</div>
      {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
    </Card>
  );
}

export default async function DashboardPage() {
  const summary = await getDashboardSummary();

  return (
    <div>
      <PageHeader
        title="Dashboard"
        sub={new Date().toLocaleDateString("en-IN", {
          weekday: "long",
          day: "numeric",
          month: "long",
        })}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi
          label="Sales"
          value={`₹${summary.sales.revenue}`}
          sub={`${summary.sales.orderCount} orders`}
        />
        <Kpi label="Avg order value" value={`₹${summary.sales.avgOrderValue}`} />
        <Kpi label="Active orders" value={String(summary.kitchen.activeOrders)} sub="in kitchen" />
        <Kpi
          label="Tables"
          value={`${summary.tables.occupied} / ${summary.tables.total}`}
          sub={`${summary.tables.available} free`}
        />
        <Kpi
          label="Low stock"
          value={String(summary.lowStockCount)}
          sub={summary.lowStockCount ? "needs reorder" : "all good"}
        />
      </div>
      <p className="mt-6 text-sm text-muted-foreground">
        Sales trend, top-selling items, and alerts land here in Milestone 18, once Orders, Tables,
        and Inventory have real data to summarize.
      </p>
    </div>
  );
}
