"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";

export type SerializedRestaurantSettings = {
  name: string;
  address: string | null;
  gstin: string | null;
  taxRate: string;
  taxInclusive: boolean;
  serviceChargeRate: string | null;
  cashierDiscountCapPercent: string;
  autoAcceptAggregatorOrders: boolean;
};

export function SettingsForm({ initial }: { initial: SerializedRestaurantSettings }) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [address, setAddress] = useState(initial.address ?? "");
  const [gstin, setGstin] = useState(initial.gstin ?? "");
  const [taxRate, setTaxRate] = useState(Number(initial.taxRate));
  const [taxInclusive, setTaxInclusive] = useState(initial.taxInclusive);
  const [serviceChargeRate, setServiceChargeRate] = useState(Number(initial.serviceChargeRate ?? 0));
  const [cashierCap, setCashierCap] = useState(Number(initial.cashierDiscountCapPercent));
  const [autoAccept, setAutoAccept] = useState(initial.autoAcceptAggregatorOrders);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    setSaved(false);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name,
        address: address || undefined,
        gstin: gstin || undefined,
        taxRate,
        taxInclusive,
        serviceChargeRate,
        cashierDiscountCapPercent: cashierCap,
        autoAcceptAggregatorOrders: autoAccept,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not save settings.");
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3 p-5">
          <div className="text-sm font-medium">Restaurant profile</div>
          <div className="space-y-1.5">
            <Label htmlFor="set-name">Name</Label>
            <Input id="set-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="set-address">Address</Label>
            <Input id="set-address" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="set-gstin">GSTIN</Label>
            <Input id="set-gstin" value={gstin} onChange={(e) => setGstin(e.target.value)} />
          </div>
        </Card>

        <Card className="space-y-3 p-5">
          <div className="text-sm font-medium">Billing</div>
          <div className="space-y-1.5">
            <Label htmlFor="set-tax">GST rate %</Label>
            <Input
              id="set-tax"
              type="number"
              value={taxRate}
              onChange={(e) => setTaxRate(Number(e.target.value))}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={taxInclusive} onChange={(e) => setTaxInclusive(e.target.checked)} />
            Menu prices are tax-inclusive
          </label>
          <div className="space-y-1.5">
            <Label htmlFor="set-service">Service charge %</Label>
            <Input
              id="set-service"
              type="number"
              value={serviceChargeRate}
              onChange={(e) => setServiceChargeRate(Number(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="set-cap">Cashier discount cap %</Label>
            <Input
              id="set-cap"
              type="number"
              value={cashierCap}
              onChange={(e) => setCashierCap(Number(e.target.value))}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={autoAccept} onChange={(e) => setAutoAccept(e.target.checked)} />
            Auto-accept Zomato/Swiggy orders
          </label>
        </Card>
      </div>

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      {saved && !error && <p className="mt-4 text-sm text-green-700">Settings saved.</p>}
      <Button className="mt-4" disabled={!name.trim() || saving} onClick={submit}>
        Save changes
      </Button>
    </div>
  );
}
