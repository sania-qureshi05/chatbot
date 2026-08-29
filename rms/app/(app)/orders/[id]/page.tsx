import { notFound } from "next/navigation";
import { requireCurrentUser } from "@/lib/auth/currentUser";
import { getOrder } from "@/lib/services/orders";
import { ServiceError } from "@/lib/serviceError";
import { PageHeader } from "@/components/layout/page-header";
import { OrderDetailView, type SerializedOrderDetail } from "@/components/orders/order-detail";

export default async function OrderDetailPage({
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

  return (
    <div>
      <PageHeader title={`Order ${id.slice(-6).toUpperCase()}`} />
      <OrderDetailView order={serialize(order)} />
    </div>
  );
}

function serialize(value: unknown): SerializedOrderDetail {
  return JSON.parse(JSON.stringify(value));
}
