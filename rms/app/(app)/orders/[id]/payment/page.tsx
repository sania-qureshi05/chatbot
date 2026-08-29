import { notFound } from "next/navigation";
import { requireCurrentUser } from "@/lib/auth/currentUser";
import { getOrder } from "@/lib/services/orders";
import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";
import { PageHeader } from "@/components/layout/page-header";
import { BillView, type SerializedBillOrder } from "@/components/orders/bill-view";

export default async function BillPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireCurrentUser();
  const { id } = await params;

  let order;
  try {
    order = await getOrder(user.restaurantId, id);
  } catch (err) {
    if (err instanceof ServiceError && err.code === "NOT_FOUND") notFound();
    throw err;
  }

  const restaurant = await prisma.restaurant.findUniqueOrThrow({
    where: { id: user.restaurantId },
    select: { cashierDiscountCapPercent: true },
  });

  return (
    <div>
      <PageHeader title={`Bill — Order ${id.slice(-6).toUpperCase()}`} />
      <BillView
        order={serialize(order)}
        cashierCapPercent={Number(restaurant.cashierDiscountCapPercent)}
      />
    </div>
  );
}

function serialize(value: unknown): SerializedBillOrder {
  return JSON.parse(JSON.stringify(value));
}
