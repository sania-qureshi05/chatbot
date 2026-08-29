import { requireCurrentUser } from "@/lib/auth/currentUser";
import { listAuditLog } from "@/lib/services/auditLog";
import { PageHeader } from "@/components/layout/page-header";
import { AuditLogView, type SerializedAuditEntry } from "@/components/audit/audit-log-view";

export default async function AuditLogPage() {
  const user = await requireCurrentUser();
  const entries = await listAuditLog({
    restaurantId: user.restaurantId,
    actingUserId: user.id,
    actingUserRole: user.role,
  });

  return (
    <div>
      <PageHeader
        title="Audit log"
        sub={
          user.role === "OWNER"
            ? "Every sensitive write, with before/after"
            : "Manager view — own actions + operational entries"
        }
      />
      <AuditLogView entries={serialize(entries)} />
    </div>
  );
}

function serialize(value: unknown): SerializedAuditEntry[] {
  return JSON.parse(JSON.stringify(value));
}
