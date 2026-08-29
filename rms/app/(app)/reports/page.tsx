import { requireCurrentUser } from "@/lib/auth/currentUser";
import { PageHeader } from "@/components/layout/page-header";
import { ReportsView } from "@/components/reports/reports-view";

export default async function ReportsPage() {
  await requireCurrentUser();

  return (
    <div>
      <PageHeader title="Reports" sub="Sales, menu performance, inventory, and expenses & P&L" />
      <ReportsView />
    </div>
  );
}
