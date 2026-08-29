import { notFound } from "next/navigation";
import { requireCurrentUser } from "@/lib/auth/currentUser";
import { getOrder } from "@/lib/services/orders";
import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";
import { ReceiptView, type SerializedReceiptOrder } from "@/components/orders/receipt-view";

export default async function ReceiptPage({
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
    select: { name: true },
  });

  return <ReceiptView order={serialize(order)} restaurantName={restaurant.name} />;
}

function serialize(value: unknown): SerializedReceiptOrder {
  return JSON.parse(JSON.stringify(value));
}
