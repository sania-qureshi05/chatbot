import { requireCurrentUser } from "@/lib/auth/currentUser";
import { prisma } from "@/lib/prisma";
import { Sidebar } from "@/components/layout/sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCurrentUser();
  const restaurant = await prisma.restaurant.findUniqueOrThrow({
    where: { id: user.restaurantId },
    select: { name: true },
  });

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <Sidebar role={user.role} restaurantName={restaurant.name} userName={user.name} />
      <main className="min-w-0 flex-1 overflow-auto p-6">{children}</main>
    </div>
  );
}
