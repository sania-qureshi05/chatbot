import { requireCurrentUser } from "@/lib/auth/currentUser";
import { listStaff } from "@/lib/services/staff";
import { PageHeader } from "@/components/layout/page-header";
import { StaffManager, type SerializedStaff } from "@/components/staff/staff-manager";

export default async function StaffPage() {
  const user = await requireCurrentUser();
  const staff = await listStaff(user.restaurantId);

  return (
    <div>
      <PageHeader
        title="Staff"
        sub={
          user.role === "MANAGER"
            ? "As Manager you can manage Cashier, Waiter, and Kitchen accounts only"
            : "Full account control"
        }
      />
      <StaffManager initialStaff={serialize(staff)} currentRole={user.role} />
    </div>
  );
}

function serialize(value: unknown): SerializedStaff[] {
  return JSON.parse(JSON.stringify(value));
}
