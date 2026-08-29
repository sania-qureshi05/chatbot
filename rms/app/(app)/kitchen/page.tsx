import { requireCurrentUser } from "@/lib/auth/currentUser";
import { getKitchenQueue } from "@/lib/services/kitchen";
import { KitchenBoard, type KitchenOrder } from "@/components/kitchen/kitchen-board";

export default async function KitchenPage() {
  const user = await requireCurrentUser();
  const queue = await getKitchenQueue(user.restaurantId);

  return <KitchenBoard initialOrders={serialize(queue)} />;
}

function serialize(value: unknown): KitchenOrder[] {
  return JSON.parse(JSON.stringify(value));
}
