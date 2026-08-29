import { requireCurrentUser } from "@/lib/auth/currentUser";
import { getSettings } from "@/lib/services/settings";
import { PageHeader } from "@/components/layout/page-header";
import { PermissionDenied } from "@/components/permission-denied";
import { SettingsForm, type SerializedRestaurantSettings } from "@/components/settings/settings-form";

export default async function SettingsPage() {
  const user = await requireCurrentUser();
  if (user.role !== "OWNER") {
    return <PermissionDenied message="Only the Owner can change restaurant settings." />;
  }

  const restaurant = await getSettings(user.restaurantId);

  return (
    <div>
      <PageHeader
        title="Settings"
        sub="Owner only — changes here affect every bill from now on (past orders keep their snapshot)"
      />
      <SettingsForm initial={serialize(restaurant)} />
    </div>
  );
}

function serialize(value: unknown): SerializedRestaurantSettings {
  return JSON.parse(JSON.stringify(value));
}
