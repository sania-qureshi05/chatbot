import { requireCurrentUser } from "@/lib/auth/currentUser";
import { listCategories, listItems } from "@/lib/services/menu";
import { listIngredients } from "@/lib/services/inventory";
import { PageHeader } from "@/components/layout/page-header";
import {
  MenuManager,
  type SerializedMenuItem,
  type SerializedIngredientOption,
} from "@/components/menu/menu-manager";

export default async function MenuPage() {
  const user = await requireCurrentUser();
  const [categories, items, ingredients] = await Promise.all([
    listCategories(user.restaurantId),
    listItems(user.restaurantId),
    listIngredients(user.restaurantId),
  ]);

  return (
    <div>
      <PageHeader title="Menu" sub={`${items.length} items · ${categories.length} categories`} />
      <MenuManager
        initialCategories={categories}
        initialItems={serializeItems(items)}
        ingredients={serializeIngredients(ingredients)}
      />
    </div>
  );
}

// Decimal fields (basePrice, priceDelta) don't survive the Server -> Client boundary
// as class instances — JSON round-trip turns them into strings, matching
// SerializedMenuItem's shape.
function serializeItems(value: unknown): SerializedMenuItem[] {
  return JSON.parse(JSON.stringify(value));
}
function serializeIngredients(value: unknown): SerializedIngredientOption[] {
  return JSON.parse(JSON.stringify(value));
}
