"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type SerializedMapping = {
  id: string;
  channel: "ZOMATO" | "SWIGGY";
  externalItemId: string;
  channelPrice: string | null;
  isActive: boolean;
  menuItem: { id: string; name: string; basePrice: string; isAvailable: boolean };
};
export type SerializedMenuItemOption = { id: string; name: string; basePrice: string };

const CHANNEL_LABEL: Record<string, string> = { ZOMATO: "Zomato", SWIGGY: "Swiggy" };
const inr = (v: string) => `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function ChannelMappingManager({
  initialMappings,
  menuItems,
}: {
  initialMappings: SerializedMapping[];
  menuItems: SerializedMenuItemOption[];
}) {
  const router = useRouter();
  const [mappings, setMappings] = useState(initialMappings);
  const [addOpen, setAddOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/channel-mappings");
    if (res.ok) setMappings((await res.json()).data);
    router.refresh();
  }

  async function toggleActive(mapping: SerializedMapping) {
    setError(null);
    const res = await fetch(`/api/channel-mappings/${mapping.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isActive: !mapping.isActive }),
    });
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not update mapping.");
      return;
    }
    await refresh();
  }

  return (
    <div>
      <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
        Partner approval status: <b>pending</b> — this screen works against a mock webhook until
        Zomato/Swiggy POS-partner approval lands (see the decision log).
      </div>

      <div className="mb-3 flex justify-end">
        <Button size="sm" onClick={() => setAddOpen(true)} disabled={menuItems.length === 0}>
          Map item
        </Button>
      </div>

      {error && <p className="mb-3 text-sm text-destructive">{error}</p>}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Menu item</th>
              <th className="px-4 py-2.5 font-medium">Channel</th>
              <th className="px-4 py-2.5 font-medium">External ID</th>
              <th className="px-4 py-2.5 font-medium">Channel price</th>
              <th className="px-4 py-2.5 font-medium">Live on platform</th>
              <th className="px-4 py-2.5 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {mappings.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  No items mapped yet.
                </td>
              </tr>
            ) : (
              mappings.map((m) => (
                <tr key={m.id} className="border-b last:border-0">
                  <td className="px-4 py-2.5 font-medium">{m.menuItem.name}</td>
                  <td className="px-4 py-2.5">{CHANNEL_LABEL[m.channel]}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{m.externalItemId}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {m.channelPrice ? inr(m.channelPrice) : `base ${inr(m.menuItem.basePrice)}`}
                  </td>
                  <td className="px-4 py-2.5">
                    <button
                      onClick={() => toggleActive(m)}
                      className={`relative h-5 w-9 rounded-full transition-colors ${m.isActive ? "bg-green-600" : "bg-muted-foreground/30"}`}
                    >
                      <span
                        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${m.isActive ? "translate-x-4" : "translate-x-0.5"}`}
                      />
                    </button>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await fetch(`/api/channel-mappings/${m.id}`, { method: "DELETE" });
                        await refresh();
                      }}
                    >
                      Remove
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {addOpen && (
        <AddMappingDialog
          menuItems={menuItems}
          onClose={() => setAddOpen(false)}
          onCreated={async () => {
            setAddOpen(false);
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function AddMappingDialog({
  menuItems,
  onClose,
  onCreated,
}: {
  menuItems: SerializedMenuItemOption[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [menuItemId, setMenuItemId] = useState(menuItems[0]?.id ?? "");
  const [channel, setChannel] = useState<"ZOMATO" | "SWIGGY">("ZOMATO");
  const [externalItemId, setExternalItemId] = useState("");
  const [channelPrice, setChannelPrice] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    const res = await fetch("/api/channel-mappings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        menuItemId,
        channel,
        externalItemId,
        channelPrice: channelPrice > 0 ? channelPrice : undefined,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not save mapping.");
      return;
    }
    onCreated();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Map item to channel</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Menu item</Label>
            <Select value={menuItemId} onValueChange={(v) => v && setMenuItemId(v)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {menuItems.map((i) => (
                  <SelectItem key={i.id} value={i.id}>
                    {i.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Channel</Label>
            <Select value={channel} onValueChange={(v) => v && setChannel(v as "ZOMATO" | "SWIGGY")}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ZOMATO">Zomato</SelectItem>
                <SelectItem value="SWIGGY">Swiggy</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mapping-external-id">External item ID</Label>
            <Input
              id="mapping-external-id"
              placeholder="ZM-10099"
              value={externalItemId}
              onChange={(e) => setExternalItemId(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mapping-price">Channel price (optional, commission-adjusted)</Label>
            <Input
              id="mapping-price"
              type="number"
              value={channelPrice || ""}
              onChange={(e) => setChannelPrice(Number(e.target.value))}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={!menuItemId || !externalItemId.trim() || saving} onClick={submit}>
            Save mapping
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
