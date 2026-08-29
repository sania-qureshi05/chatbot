import Link from "next/link";
import { requireCurrentUser } from "@/lib/auth/currentUser";
import { listIngredients, getLowStockIngredients } from "@/lib/services/inventory";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const inr = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default async function InventoryPage() {
  const user = await requireCurrentUser();
  const [ingredients, lowStock] = await Promise.all([
    listIngredients(user.restaurantId),
    getLowStockIngredients(user.restaurantId),
  ]);

  const stockValue = ingredients.reduce(
    (sum, i) => sum + Number(i.currentStock) * Number(i.costPerUnit),
    0,
  );

  return (
    <div>
      <PageHeader
        title="Inventory"
        sub="Stock overview across all raw ingredients"
        right={
          <>
            <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/inventory/transactions" />}>
              Transactions
            </Button>
            <Button size="sm" nativeButton={false} render={<Link href="/inventory/ingredients" />}>
              Manage ingredients
            </Button>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Stock value</div>
          <div className="mt-1 text-xl font-semibold">{inr(stockValue)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Ingredients tracked</div>
          <div className="mt-1 text-xl font-semibold">{ingredients.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Low stock</div>
          <div className="mt-1 text-xl font-semibold text-destructive">{lowStock.length}</div>
        </Card>
      </div>

      <div className="mb-2 text-sm font-medium">Low stock</div>
      {lowStock.length === 0 ? (
        <p className="text-sm text-muted-foreground">Everything is above its reorder threshold.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Ingredient</th>
                <th className="px-4 py-2.5 font-medium">Stock</th>
                <th className="px-4 py-2.5 font-medium">Threshold</th>
              </tr>
            </thead>
            <tbody>
              {lowStock.map((i) => (
                <tr key={i.id} className="border-b last:border-0">
                  <td className="px-4 py-2.5 font-medium">{i.name}</td>
                  <td className="px-4 py-2.5 text-destructive">
                    {i.currentStock.toString()} {i.unit}
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {i.reorderThreshold.toString()} {i.unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
