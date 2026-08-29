import { requireCurrentUser } from "@/lib/auth/currentUser";
import { listTableSections } from "@/lib/services/tables";
import { PageHeader } from "@/components/layout/page-header";
import { TablesGrid } from "@/components/tables/tables-grid";

export default async function TablesPage() {
  const user = await requireCurrentUser();
  const sections = await listTableSections(user.restaurantId);

  return (
    <div>
      <PageHeader
        title="Tables"
        sub="Tap a table to see its status; use Override to correct it manually"
      />
      <TablesGrid initialSections={sections} />
    </div>
  );
}
