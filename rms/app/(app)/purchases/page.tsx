import { requireCurrentUser } from "@/lib/auth/currentUser";
import { listSuppliers } from "@/lib/services/suppliers";
import { listPurchases } from "@/lib/services/purchases";
import { listIngredients } from "@/lib/services/inventory";
import { PageHeader } from "@/components/layout/page-header";
import {
  PurchasesManager,
  type SerializedSupplier,
  type SerializedPurchase,
  type SerializedIngredientOption,
} from "@/components/purchases/purchases-manager";

export default async function PurchasesPage() {
  const user = await requireCurrentUser();
  const [suppliers, purchases, ingredients] = await Promise.all([
    listSuppliers(user.restaurantId),
    listPurchases(user.restaurantId),
    listIngredients(user.restaurantId),
  ]);

  return (
    <div>
      <PageHeader title="Suppliers & Purchases" sub="Supplier records and restocking history" />
      <PurchasesManager
        initialSuppliers={serializeSuppliers(suppliers)}
        initialPurchases={serializePurchases(purchases)}
        ingredients={serializeIngredients(ingredients)}
      />
    </div>
  );
}

function serializeSuppliers(value: unknown): SerializedSupplier[] {
  return JSON.parse(JSON.stringify(value));
}
function serializePurchases(value: unknown): SerializedPurchase[] {
  return JSON.parse(JSON.stringify(value));
}
function serializeIngredients(value: unknown): SerializedIngredientOption[] {
  return JSON.parse(JSON.stringify(value));
}
