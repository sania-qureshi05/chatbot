import { requireCurrentUser } from "@/lib/auth/currentUser";
import { prisma } from "@/lib/prisma";
import { listCategories, listItems } from "@/lib/services/menu";
import { listTables } from "@/lib/services/tables";
import { PageHeader } from "@/components/layout/page-header";
import {
  PosClient,
  type SerializedCategory,
  type SerializedMenuItem,
  type SerializedTable,
  type SerializedSettings,
} from "@/components/pos/pos-client";

export default async function PosPage({
  searchParams,
}: {
  searchParams: Promise<{ tableId?: string }>;
}) {
  const user = await requireCurrentUser();
  const { tableId } = await searchParams;

  const [categories, items, tables, restaurant] = await Promise.all([
    listCategories(user.restaurantId),
    listItems(user.restaurantId),
    listTables(user.restaurantId),
    prisma.restaurant.findUniqueOrThrow({
      where: { id: user.restaurantId },
      select: {
        taxRate: true,
        taxInclusive: true,
        serviceChargeRate: true,
        cashierDiscountCapPercent: true,
      },
    }),
  ]);

  return (
    <div className="flex h-[calc(100vh-3rem)] flex-col">
      <PageHeader title="POS" sub="Build a cart and send it to the kitchen" />
      <PosClient
        categories={serializeCategories(categories)}
        items={serializeItems(items)}
        tables={serializeTables(tables)}
        settings={serializeSettings(restaurant)}
        initialTableId={tableId}
      />
    </div>
  );
}

// Decimal fields don't survive the Server -> Client boundary as class instances — JSON
// round-tripping turns them into strings, matching each Serialized* type's shape.
function serializeCategories(value: unknown): SerializedCategory[] {
  return JSON.parse(JSON.stringify(value));
}
function serializeItems(value: unknown): SerializedMenuItem[] {
  return JSON.parse(JSON.stringify(value));
}
function serializeTables(value: unknown): SerializedTable[] {
  return JSON.parse(JSON.stringify(value));
}
function serializeSettings(value: unknown): SerializedSettings {
  return JSON.parse(JSON.stringify(value));
}
