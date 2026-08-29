export type DashboardSummary = {
  sales: { revenue: string; orderCount: number; avgOrderValue: string };
  tables: { available: number; occupied: number; billing: number; reserved: number; total: number };
  kitchen: { activeOrders: number };
  lowStockCount: number;
};

/** Stub per 11-development-roadmap.md's Milestone 4 task ("/api/dashboard/summary
 * (stubbed/minimal)") — wired to real aggregates in Milestone 18, once Orders,
 * Tables, and Inventory have real read paths of their own to aggregate over. Shared
 * by the dashboard page (calls this directly, as a Server Component should) and the
 * API route (for later client-side polling/refresh). */
export async function getDashboardSummary(): Promise<DashboardSummary> {
  return {
    sales: { revenue: "0.00", orderCount: 0, avgOrderValue: "0.00" },
    tables: { available: 0, occupied: 0, billing: 0, reserved: 0, total: 0 },
    kitchen: { activeOrders: 0 },
    lowStockCount: 0,
  };
}
