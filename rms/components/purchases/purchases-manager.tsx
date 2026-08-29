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

export type SerializedSupplier = {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
};
export type SerializedIngredientOption = { id: string; name: string; unit: string };
export type SerializedPurchase = {
  id: string;
  purchaseDate: string;
  totalAmount: string;
  supplier: { name: string };
  items: { id: string; quantity: string; unitCost: string; ingredient: { name: string; unit: string } }[];
};

const inr = (v: string | number) =>
  `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function PurchasesManager({
  initialSuppliers,
  initialPurchases,
  ingredients,
}: {
  initialSuppliers: SerializedSupplier[];
  initialPurchases: SerializedPurchase[];
  ingredients: SerializedIngredientOption[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"purchases" | "suppliers">("purchases");
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [purchases, setPurchases] = useState(initialPurchases);
  const [addSupplierOpen, setAddSupplierOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SerializedSupplier | null>(null);
  const [newPurchaseOpen, setNewPurchaseOpen] = useState(false);

  async function refreshSuppliers() {
    const res = await fetch("/api/suppliers");
    if (res.ok) setSuppliers((await res.json()).data);
  }

  async function refreshPurchases() {
    const res = await fetch("/api/purchases");
    if (res.ok) setPurchases((await res.json()).data);
    router.refresh();
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border text-sm">
          {(["purchases", "suppliers"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 capitalize ${tab === t ? "bg-primary text-primary-foreground" : "bg-background"}`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="ml-auto">
          {tab === "purchases" ? (
            <Button
              size="sm"
              disabled={suppliers.length === 0 || ingredients.length === 0}
              onClick={() => setNewPurchaseOpen(true)}
            >
              New purchase
            </Button>
          ) : (
            <Button size="sm" onClick={() => setAddSupplierOpen(true)}>
              Add supplier
            </Button>
          )}
        </div>
      </div>

      {tab === "purchases" ? (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Date</th>
                <th className="px-4 py-2.5 font-medium">Supplier</th>
                <th className="px-4 py-2.5 font-medium">Items</th>
                <th className="px-4 py-2.5 font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {purchases.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    {suppliers.length === 0
                      ? "Add a supplier first, then record a purchase."
                      : "No purchases recorded yet."}
                  </td>
                </tr>
              ) : (
                purchases.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted-foreground">
                      {new Date(p.purchaseDate).toLocaleString("en-IN", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-2.5 font-medium">{p.supplier.name}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {p.items.map((i) => `${i.quantity}${i.ingredient.unit} ${i.ingredient.name}`).join(", ")}
                    </td>
                    <td className="px-4 py-2.5 font-medium">{inr(p.totalAmount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 font-medium">Contact</th>
                <th className="px-4 py-2.5 font-medium">Phone</th>
                <th className="px-4 py-2.5 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {suppliers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    No suppliers yet.
                  </td>
                </tr>
              ) : (
                suppliers.map((s) => (
                  <tr key={s.id} className="border-b last:border-0">
                    <td className="px-4 py-2.5 font-medium">{s.name}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{s.contactName ?? "—"}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{s.phone ?? "—"}</td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setEditingSupplier(s)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            await fetch(`/api/suppliers/${s.id}`, { method: "DELETE" });
                            await refreshSuppliers();
                          }}
                        >
                          Remove
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {addSupplierOpen && (
        <SupplierDialog
          supplier={null}
          onClose={() => setAddSupplierOpen(false)}
          onSaved={async () => {
            setAddSupplierOpen(false);
            await refreshSuppliers();
          }}
        />
      )}

      {editingSupplier && (
        <SupplierDialog
          supplier={editingSupplier}
          onClose={() => setEditingSupplier(null)}
          onSaved={async () => {
            setEditingSupplier(null);
            await refreshSuppliers();
          }}
        />
      )}

      {newPurchaseOpen && (
        <NewPurchaseDialog
          suppliers={suppliers}
          ingredients={ingredients}
          onClose={() => setNewPurchaseOpen(false)}
          onSaved={async () => {
            setNewPurchaseOpen(false);
            await refreshPurchases();
          }}
        />
      )}
    </div>
  );
}

function SupplierDialog({
  supplier,
  onClose,
  onSaved,
}: {
  supplier: SerializedSupplier | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(supplier?.name ?? "");
  const [contactName, setContactName] = useState(supplier?.contactName ?? "");
  const [phone, setPhone] = useState(supplier?.phone ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    const body = { name, contactName: contactName || undefined, phone: phone || undefined };
    const res = supplier
      ? await fetch(`/api/suppliers/${supplier.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        })
      : await fetch("/api/suppliers", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not save supplier.");
      return;
    }
    onSaved();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{supplier ? "Edit supplier" : "Add supplier"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="sup-name">Name</Label>
            <Input id="sup-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sup-contact">Contact name</Label>
            <Input id="sup-contact" value={contactName} onChange={(e) => setContactName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sup-phone">Phone</Label>
            <Input id="sup-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={!name.trim() || saving} onClick={submit}>
            Save supplier
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type PurchaseLine = { ingredientId: string; ingredientName: string; unit: string; quantity: number; unitCost: number };

function NewPurchaseDialog({
  suppliers,
  ingredients,
  onClose,
  onSaved,
}: {
  suppliers: SerializedSupplier[];
  ingredients: SerializedIngredientOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? "");
  const [lines, setLines] = useState<PurchaseLine[]>([]);
  const [ingredientId, setIngredientId] = useState(ingredients[0]?.id ?? "");
  const [quantity, setQuantity] = useState(0);
  const [unitCost, setUnitCost] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const total = lines.reduce((sum, l) => sum + l.quantity * l.unitCost, 0);

  function addLine() {
    if (!ingredientId || quantity <= 0) return;
    const ingredient = ingredients.find((i) => i.id === ingredientId);
    if (!ingredient) return;
    setLines((prev) => [
      ...prev.filter((l) => l.ingredientId !== ingredientId),
      { ingredientId, ingredientName: ingredient.name, unit: ingredient.unit, quantity, unitCost },
    ]);
    setQuantity(0);
    setUnitCost(0);
  }

  async function submit() {
    setSaving(true);
    setError(null);
    const res = await fetch("/api/purchases", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        supplierId,
        lines: lines.map((l) => ({
          ingredientId: l.ingredientId,
          quantity: l.quantity,
          unitCost: l.unitCost,
        })),
      }),
    });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not save purchase.");
      return;
    }
    onSaved();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-auto">
        <DialogHeader>
          <DialogTitle>New purchase</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Supplier</Label>
            <Select value={supplierId} onValueChange={(v) => v && setSupplierId(v)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {suppliers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="border-t pt-3">
            <div className="mb-1.5 text-xs font-medium text-muted-foreground">Line items</div>
            {lines.map((l) => (
              <div key={l.ingredientId} className="flex items-center justify-between py-1 text-sm">
                <span>
                  {l.quantity}
                  {l.unit} {l.ingredientName} @ {inr(l.unitCost)}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setLines((prev) => prev.filter((x) => x.ingredientId !== l.ingredientId))}
                >
                  Remove
                </Button>
              </div>
            ))}
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              <Select value={ingredientId} onValueChange={(v) => v && setIngredientId(v)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ingredients.map((i) => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                placeholder="Qty"
                value={quantity || ""}
                onChange={(e) => setQuantity(Number(e.target.value))}
              />
              <Input
                type="number"
                placeholder="Unit cost"
                value={unitCost || ""}
                onChange={(e) => setUnitCost(Number(e.target.value))}
              />
            </div>
            <Button size="sm" variant="outline" className="mt-1.5" onClick={addLine}>
              Add line
            </Button>
          </div>

          <div className="flex justify-between border-t pt-2 text-sm font-semibold">
            <span>Total</span>
            <span>{inr(total)}</span>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={!supplierId || lines.length === 0 || saving} onClick={submit}>
            Save purchase
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
