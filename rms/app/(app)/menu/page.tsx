import { requireCurrentUser } from "@/lib/auth/currentUser";
import { listCategories, listItems } from "@/lib/services/menu";
import { PageHeader } from "@/components/layout/page-header";
import { MenuManager, type SerializedMenuItem } from "@/components/menu/menu-manager";

export default async function MenuPage() {
  const user = await requireCurrentUser();
  const [categories, items] = await Promise.all([
    listCategories(user.restaurantId),
    listItems(user.restaurantId),
  ]);

  return (
    <div>
      <PageHeader title="Menu" sub={`${items.length} items · ${categories.length} categories`} />
      <MenuManager initialCategories={categories} initialItems={serialize(items)} />
    </div>
  );
}

// Decimal fields (basePrice, priceDelta) don't survive the Server -> Client boundary
// as class instances — JSON round-trip turns them into strings, matching
// SerializedMenuItem's shape.
function serialize(value: unknown): SerializedMenuItem[] {
  return JSON.parse(JSON.stringify(value));
}
