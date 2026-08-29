import { requireCurrentUser } from "@/lib/auth/currentUser";
import { listChannelMappings } from "@/lib/services/channelMapping";
import { listItems } from "@/lib/services/menu";
import { PageHeader } from "@/components/layout/page-header";
import {
  ChannelMappingManager,
  type SerializedMapping,
  type SerializedMenuItemOption,
} from "@/components/channel-mapping/channel-mapping-manager";

export default async function ChannelMappingPage() {
  const user = await requireCurrentUser();
  const [mappings, items] = await Promise.all([
    listChannelMappings(user.restaurantId),
    listItems(user.restaurantId),
  ]);

  return (
    <div>
      <PageHeader
        title="Channel mapping"
        sub="Link menu items to their Zomato / Swiggy catalog IDs; out-of-stock toggles propagate here automatically"
      />
      <ChannelMappingManager
        initialMappings={serializeMappings(mappings)}
        menuItems={serializeItems(items)}
      />
    </div>
  );
}

function serializeMappings(value: unknown): SerializedMapping[] {
  return JSON.parse(JSON.stringify(value));
}
function serializeItems(value: unknown): SerializedMenuItemOption[] {
  return JSON.parse(JSON.stringify(value));
}
