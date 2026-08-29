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

export type SerializedIngredient = {
  id: string;
  name: string;
  unit: string;
  currentStock: string;
  reorderThreshold: string;
  costPerUnit: string;
};

export function IngredientsManager({ initialIngredients }: { initialIngredients: SerializedIngredient[] }) {
  const router = useRouter();
  const [ingredients, setIngredients] = useState(initialIngredients);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<SerializedIngredient | null>(null);
  const [adjusting, setAdjusting] = useState<SerializedIngredient | null>(null);

  async function refresh() {
    const res = await fetch("/api/ingredients");
    if (res.ok) setIngredients((await res.json()).data);
    router.refresh();
  }

  return (
    <div>
      <div className="mb-3 flex justify-end">
        <Button size="sm" onClick={() => setAddOpen(true)}>
          Add ingredient
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Name</th>
              <th className="px-4 py-2.5 font-medium">Unit</th>
              <th className="px-4 py-2.5 font-medium">Stock</th>
              <th className="px-4 py-2.5 font-medium">Threshold</th>
              <th className="px-4 py-2.5 font-medium">Cost/unit</th>
              <th className="px-4 py-2.5 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {ingredients.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  No ingredients yet.
                </td>
              </tr>
            ) : (
              ingredients.map((i) => {
                const low = Number(i.currentStock) < Number(i.reorderThreshold);
                return (
                  <tr key={i.id} className="border-b last:border-0">
                    <td className="px-4 py-2.5 font-medium">{i.name}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{i.unit}</td>
                    <td className={`px-4 py-2.5 ${low ? "font-medium text-destructive" : ""}`}>
                      {i.currentStock}
                      {low && " ⚠"}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{i.reorderThreshold}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">₹{i.costPerUnit}</td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => setAdjusting(i)}>
                          Adjust stock
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditing(i)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            await fetch(`/api/ingredients/${i.id}`, { method: "DELETE" });
                            await refresh();
                          }}
                        >
                          Remove
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {(addOpen || editing) && (
        <IngredientDialog
          ingredient={editing}
          onClose={() => {
            setAddOpen(false);
            setEditing(null);
          }}
          onSaved={async () => {
            setAddOpen(false);
            setEditing(null);
            await refresh();
          }}
        />
      )}

      {adjusting && (
        <AdjustStockDialog
          ingredient={adjusting}
          onClose={() => setAdjusting(null)}
          onSaved={async () => {
            setAdjusting(null);
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function IngredientDialog({
  ingredient,
  onClose,
  onSaved,
}: {
  ingredient: SerializedIngredient | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(ingredient?.name ?? "");
  const [unit, setUnit] = useState(ingredient?.unit ?? "g");
  const [reorderThreshold, setReorderThreshold] = useState(
    ingredient ? Number(ingredient.reorderThreshold) : 0,
  );
  const [costPerUnit, setCostPerUnit] = useState(ingredient ? Number(ingredient.costPerUnit) : 0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    const body = { name, unit, reorderThreshold, costPerUnit };
    const res = ingredient
      ? await fetch(`/api/ingredients/${ingredient.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        })
      : await fetch("/api/ingredients", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not save ingredient.");
      return;
    }
    onSaved();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{ingredient ? "Edit ingredient" : "Add ingredient"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ing-name">Name</Label>
              <Input id="ing-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ing-unit">Unit</Label>
              <Input id="ing-unit" placeholder="g, ml, pcs" value={unit} onChange={(e) => setUnit(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ing-threshold">Reorder threshold</Label>
              <Input
                id="ing-threshold"
                type="number"
                value={reorderThreshold}
                onChange={(e) => setReorderThreshold(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ing-cost">Cost per unit (₹)</Label>
              <Input
                id="ing-cost"
                type="number"
                value={costPerUnit}
                onChange={(e) => setCostPerUnit(Number(e.target.value))}
              />
            </div>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={!name.trim() || !unit.trim() || saving} onClick={submit}>
            Save ingredient
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AdjustStockDialog({
  ingredient,
  onClose,
  onSaved,
}: {
  ingredient: SerializedIngredient;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [type, setType] = useState<"MANUAL_ADJUSTMENT" | "WASTAGE">("MANUAL_ADJUSTMENT");
  const [quantity, setQuantity] = useState(0);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/ingredients/${ingredient.id}/adjust`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ quantity, type, reason }),
    });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not adjust stock.");
      return;
    }
    onSaved();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adjust stock — {ingredient.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Current stock: {ingredient.currentStock} {ingredient.unit}. Enter a positive quantity to add
            stock, negative to remove (e.g. wastage).
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={type} onValueChange={(v) => v && setType(v as typeof type)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MANUAL_ADJUSTMENT">Manual adjustment</SelectItem>
                  <SelectItem value="WASTAGE">Wastage</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-quantity">Quantity ({ingredient.unit})</Label>
              <Input
                id="adj-quantity"
                type="number"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adj-reason">Reason (required, audit-logged)</Label>
            <Input id="adj-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button
            className="w-full"
            disabled={quantity === 0 || reason.trim().length < 3 || saving}
            onClick={submit}
          >
            Apply adjustment
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
