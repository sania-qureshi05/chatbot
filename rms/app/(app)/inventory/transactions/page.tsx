import { requireCurrentUser } from "@/lib/auth/currentUser";
import { listInventoryTransactions } from "@/lib/services/inventory";
import { PageHeader } from "@/components/layout/page-header";

const TYPE_LABEL: Record<string, string> = {
  PURCHASE_IN: "Purchase in",
  SALE_DEDUCTION: "Sale deduction",
  MANUAL_ADJUSTMENT: "Manual adjustment",
  WASTAGE: "Wastage",
};

export default async function InventoryTransactionsPage() {
  const user = await requireCurrentUser();
  const transactions = await listInventoryTransactions(user.restaurantId);

  return (
    <div>
      <PageHeader title="Stock transactions" sub="Full audit trail of every stock change" />
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Date</th>
              <th className="px-4 py-2.5 font-medium">Ingredient</th>
              <th className="px-4 py-2.5 font-medium">Type</th>
              <th className="px-4 py-2.5 font-medium">Quantity</th>
              <th className="px-4 py-2.5 font-medium">Reason</th>
              <th className="px-4 py-2.5 font-medium">By</th>
            </tr>
          </thead>
          <tbody>
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  No stock transactions yet.
                </td>
              </tr>
            ) : (
              transactions.map((t) => (
                <tr key={t.id} className="border-b last:border-0">
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted-foreground">
                    {t.createdAt.toLocaleString("en-IN", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                  <td className="px-4 py-2.5 font-medium">{t.ingredient.name}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{TYPE_LABEL[t.type] ?? t.type}</td>
                  <td
                    className={`px-4 py-2.5 ${Number(t.quantity) < 0 ? "text-destructive" : "text-green-700"}`}
                  >
                    {Number(t.quantity) > 0 ? "+" : ""}
                    {t.quantity.toString()} {t.ingredient.unit}
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">{t.reason ?? "—"}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{t.createdBy.name}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
