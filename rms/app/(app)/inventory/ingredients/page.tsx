import { requireCurrentUser } from "@/lib/auth/currentUser";
import { listIngredients } from "@/lib/services/inventory";
import { PageHeader } from "@/components/layout/page-header";
import { IngredientsManager, type SerializedIngredient } from "@/components/inventory/ingredients-manager";

export default async function IngredientsPage() {
  const user = await requireCurrentUser();
  const ingredients = await listIngredients(user.restaurantId);

  return (
    <div>
      <PageHeader title="Ingredients" sub="Raw stock items, reorder thresholds, and cost" />
      <IngredientsManager initialIngredients={serialize(ingredients)} />
    </div>
  );
}

function serialize(value: unknown): SerializedIngredient[] {
  return JSON.parse(JSON.stringify(value));
}
