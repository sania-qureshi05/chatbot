import Link from "next/link";
import { requireCurrentUser } from "@/lib/auth/currentUser";
import { listOrders } from "@/lib/services/orders";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { OrdersTable, type SerializedOrder, type PaymentModeTotal } from "@/components/orders/orders-table";

export default async function OrdersPage() {
  const user = await requireCurrentUser();
  const result = await listOrders(user.restaurantId);

  return (
    <div>
      <PageHeader
        title="Orders"
        sub="All orders across dine-in, takeaway, and delivery channels"
        right={
          <Button size="sm" nativeButton={false} render={<Link href="/pos" />}>
            New order
          </Button>
        }
      />
      <OrdersTable
        initialOrders={serializeOrders(result.orders)}
        initialPaymentModeTotals={serializeTotals(result.paymentModeTotals)}
      />
    </div>
  );
}

function serializeOrders(value: unknown): SerializedOrder[] {
  return JSON.parse(JSON.stringify(value));
}
function serializeTotals(value: unknown): PaymentModeTotal[] {
  return JSON.parse(JSON.stringify(value));
}
