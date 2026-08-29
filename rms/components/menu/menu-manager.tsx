"use client";

import { useEffect, useState } from "react";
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
import type { listCategories } from "@/lib/services/menu";

type Category = Awaited<ReturnType<typeof listCategories>>[number];

// Decimal fields (basePrice, priceDelta) arrive from the server as strings — see
// serialize() in app/(app)/menu/page.tsx, which JSON round-trips the Prisma result.
type Variant = { id: string; name: string; priceDelta: string };
type Modifier = { id: string; name: string; priceDelta: string };
type ModifierGroupWithModifiers = {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  modifiers: Modifier[];
};
export type SerializedMenuItem = {
  id: string;
  categoryId: string;
  name: string;
  basePrice: string;
  imageUrl: string | null;
  isAvailable: boolean;
  variants: Variant[];
  modifierGroups: ModifierGroupWithModifiers[];
};

export type SerializedIngredientOption = { id: string; name: string; unit: string };

export function MenuManager({
  initialCategories,
  initialItems,
  ingredients,
}: {
  initialCategories: Category[];
  initialItems: SerializedMenuItem[];
  ingredients: SerializedIngredientOption[];
}) {
  const router = useRouter();
  const [categories, setCategories] = useState(initialCategories);
  const [items, setItems] = useState(initialItems);
  const [query, setQuery] = useState("");
  const [addCategoryOpen, setAddCategoryOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SerializedMenuItem | "new" | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  async function refresh() {
    const [catRes, itemRes] = await Promise.all([
      fetch("/api/menu-categories"),
      fetch("/api/menu-items"),
    ]);
    if (catRes.ok) setCategories((await catRes.json()).data);
    if (itemRes.ok) setItems((await itemRes.json()).data);
    router.refresh();
  }

  async function toggleAvailability(item: SerializedMenuItem) {
    const res = await fetch(`/api/menu-items/${item.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isAvailable: !item.isAvailable }),
    });
    if (res.ok) await refresh();
  }

  async function deleteItem(item: SerializedMenuItem) {
    const res = await fetch(`/api/menu-items/${item.id}`, { method: "DELETE" });
    if (res.ok) await refresh();
  }

  const filtered = items.filter((i) => i.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          placeholder="Search menu"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-56"
        />
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setAddCategoryOpen(true)}>
            Add category
          </Button>
          <Button
            size="sm"
            onClick={() => setEditingItem("new")}
            disabled={categories.length === 0}
          >
            Add item
          </Button>
        </div>
      </div>

      {categories.length === 0 ? (
        <p className="py-14 text-center text-sm text-muted-foreground">
          No categories yet — add one to start building the menu.
        </p>
      ) : (
        categories.map((category) => {
          const list = filtered.filter((i) => i.categoryId === category.id);
          if (list.length === 0) return null;
          return (
            <div key={category.id} className="mb-6">
              <div className="mb-2 flex items-center gap-2">
                <h2 className="text-sm font-semibold">{category.name}</h2>
                <button
                  onClick={() => setEditingCategory(category)}
                  className="text-xs text-muted-foreground underline hover:text-foreground"
                >
                  Rename
                </button>
              </div>
              <div className="overflow-auto rounded-xl border bg-card">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Item</th>
                      <th className="px-4 py-2.5 font-medium">Price</th>
                      <th className="px-4 py-2.5 font-medium">Variants</th>
                      <th className="px-4 py-2.5 font-medium">Add-ons</th>
                      <th className="px-4 py-2.5 font-medium">Available</th>
                      <th className="px-4 py-2.5 font-medium" />
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((item) => (
                      <tr key={item.id} className="border-t">
                        <td className="px-4 py-2.5 font-medium">{item.name}</td>
                        <td className="px-4 py-2.5">₹{item.basePrice}</td>
                        <td className="px-4 py-2.5 text-muted-foreground">
                          {item.variants.map((v) => v.name).join(" / ") || "—"}
                        </td>
                        <td className="px-4 py-2.5 text-muted-foreground">
                          {item.modifierGroups
                            .flatMap((g) => g.modifiers.map((m) => m.name))
                            .join(", ") || "—"}
                        </td>
                        <td className="px-4 py-2.5">
                          <button
                            onClick={() => toggleAvailability(item)}
                            className={`relative h-5 w-9 rounded-full transition-colors ${
                              item.isAvailable ? "bg-emerald-500" : "bg-muted"
                            }`}
                          >
                            <span
                              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                                item.isAvailable ? "translate-x-4" : "translate-x-0.5"
                              }`}
                            />
                          </button>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" onClick={() => setEditingItem(item)}>
                              Edit
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => deleteItem(item)}>
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })
      )}

      {addCategoryOpen && (
        <AddCategoryDialog
          onClose={() => setAddCategoryOpen(false)}
          onCreated={async () => {
            setAddCategoryOpen(false);
            await refresh();
          }}
        />
      )}

      {editingItem && (
        <ItemEditorDialog
          categories={categories}
          item={editingItem === "new" ? null : editingItem}
          ingredients={ingredients}
          onClose={() => setEditingItem(null)}
          onSaved={async () => {
            setEditingItem(null);
            await refresh();
          }}
        />
      )}

      {editingCategory && (
        <EditCategoryDialog
          category={editingCategory}
          onClose={() => setEditingCategory(null)}
          onSaved={async () => {
            setEditingCategory(null);
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function EditCategoryDialog({
  category,
  onClose,
  onSaved,
}: {
  category: Category;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(category.name);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/menu-categories/${category.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not rename category.");
      return;
    }
    onSaved();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename category</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="category-name">Name</Label>
            <Input id="category-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button
            className="w-full"
            disabled={!name.trim() || name === category.name || saving}
            onClick={submit}
          >
            Save
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AddCategoryDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    const res = await fetch("/api/menu-categories", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not create category.");
      return;
    }
    onCreated();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add category</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="cat-name">Name</Label>
            <Input
              id="cat-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Desserts"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={!name.trim() || saving} onClick={submit}>
            Save category
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type RecipeLine = { ingredientId: string; ingredientName: string; quantity: number };

function ItemEditorDialog({
  categories,
  item,
  ingredients,
  onClose,
  onSaved,
}: {
  categories: Category[];
  item: SerializedMenuItem | null;
  ingredients: SerializedIngredientOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? categories[0]?.id ?? "");
  const [basePrice, setBasePrice] = useState(item ? Number(item.basePrice) : 0);
  const [imageUrl, setImageUrl] = useState(item?.imageUrl ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [variants, setVariants] = useState(item?.variants ?? []);
  const [modifierGroups, setModifierGroups] = useState(item?.modifierGroups ?? []);
  const [variantName, setVariantName] = useState("");
  const [variantDelta, setVariantDelta] = useState(0);
  const [modifierName, setModifierName] = useState("");
  const [modifierDelta, setModifierDelta] = useState(0);
  const [recipeLines, setRecipeLines] = useState<RecipeLine[]>([]);
  const [recipeIngredientId, setRecipeIngredientId] = useState(ingredients[0]?.id ?? "");
  const [recipeQuantity, setRecipeQuantity] = useState(0);

  useEffect(() => {
    if (!item) return;
    fetch(`/api/menu-items/${item.id}/recipe`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!body) return;
        setRecipeLines(
          body.data.map(
            (l: { ingredientId: string; quantity: string; ingredient: { name: string } }) => ({
              ingredientId: l.ingredientId,
              ingredientName: l.ingredient.name,
              quantity: Number(l.quantity),
            }),
          ),
        );
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  async function saveRecipe(nextLines: RecipeLine[]) {
    if (!item) return;
    const res = await fetch(`/api/menu-items/${item.id}/recipe`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        lines: nextLines.map((l) => ({ ingredientId: l.ingredientId, quantity: l.quantity })),
      }),
    });
    if (res.ok) {
      const { data } = await res.json();
      setRecipeLines(
        data.map((l: { ingredientId: string; quantity: string; ingredient: { name: string } }) => ({
          ingredientId: l.ingredientId,
          ingredientName: l.ingredient.name,
          quantity: Number(l.quantity),
        })),
      );
    }
  }

  function addRecipeLine() {
    if (!recipeIngredientId || recipeQuantity <= 0) return;
    const ingredient = ingredients.find((i) => i.id === recipeIngredientId);
    if (!ingredient) return;
    const next = [
      ...recipeLines.filter((l) => l.ingredientId !== recipeIngredientId),
      { ingredientId: recipeIngredientId, ingredientName: ingredient.name, quantity: recipeQuantity },
    ];
    saveRecipe(next);
    setRecipeQuantity(0);
  }

  function removeRecipeLine(ingredientId: string) {
    saveRecipe(recipeLines.filter((l) => l.ingredientId !== ingredientId));
  }

  async function submit() {
    setSaving(true);
    setError(null);
    const body = { categoryId, name, basePrice, imageUrl: imageUrl || undefined };
    const res = item
      ? await fetch(`/api/menu-items/${item.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        })
      : await fetch("/api/menu-items", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not save item.");
      return;
    }
    onSaved();
  }

  async function addVariant() {
    if (!item || !variantName.trim()) return;
    const res = await fetch(`/api/menu-items/${item.id}/variants`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: variantName, priceDelta: variantDelta }),
    });
    if (res.ok) {
      const variant = (await res.json()).data;
      setVariants((v) => [...v, variant]);
      setVariantName("");
      setVariantDelta(0);
    }
  }

  async function removeVariant(variantId: string) {
    if (!item) return;
    const res = await fetch(`/api/menu-items/${item.id}/variants/${variantId}`, {
      method: "DELETE",
    });
    if (res.ok) setVariants((v) => v.filter((x) => x.id !== variantId));
  }

  async function addModifier() {
    if (!item || !modifierName.trim()) return;
    let groupId = modifierGroups[0]?.id;
    if (!groupId) {
      const groupRes = await fetch(`/api/menu-items/${item.id}/modifier-groups`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Add-ons", minSelect: 0, maxSelect: 5 }),
      });
      if (!groupRes.ok) return;
      const group = (await groupRes.json()).data;
      groupId = group.id;
      setModifierGroups((g) => [...g, group]);
    }
    const res = await fetch(`/api/menu-items/${item.id}/modifier-groups/${groupId}/modifiers`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: modifierName, priceDelta: modifierDelta }),
    });
    if (res.ok) {
      const modifier = (await res.json()).data;
      setModifierGroups((groups) =>
        groups.map((g) => (g.id === groupId ? { ...g, modifiers: [...g.modifiers, modifier] } : g)),
      );
      setModifierName("");
      setModifierDelta(0);
    }
  }

  async function removeModifier(groupId: string, modifierId: string) {
    if (!item) return;
    const res = await fetch(
      `/api/menu-items/${item.id}/modifier-groups/${groupId}/modifiers/${modifierId}`,
      { method: "DELETE" },
    );
    if (res.ok) {
      setModifierGroups((groups) =>
        groups.map((g) =>
          g.id === groupId
            ? { ...g, modifiers: g.modifiers.filter((m) => m.id !== modifierId) }
            : g,
        ),
      );
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-auto">
        <DialogHeader>
          <DialogTitle>{item ? "Edit item" : "Add item"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="item-name">Name</Label>
              <Input id="item-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={categoryId} onValueChange={(v) => v && setCategoryId(v)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="item-price">Base price (₹)</Label>
              <Input
                id="item-price"
                type="number"
                value={basePrice}
                onChange={(e) => setBasePrice(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-image">Image URL</Label>
              <Input
                id="item-image"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
              />
            </div>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button
            className="w-full"
            disabled={!name.trim() || !categoryId || basePrice <= 0 || saving}
            onClick={submit}
          >
            Save item
          </Button>

          {item && (
            <>
              <div className="border-t pt-3">
                <div className="mb-1.5 text-xs font-medium text-muted-foreground">Variants</div>
                {variants.map((v) => (
                  <div key={v.id} className="flex items-center justify-between py-1 text-sm">
                    <span>
                      {v.name} · {Number(v.priceDelta) >= 0 ? "+" : ""}
                      {v.priceDelta}
                    </span>
                    <Button size="sm" variant="ghost" onClick={() => removeVariant(v.id)}>
                      Remove
                    </Button>
                  </div>
                ))}
                <div className="mt-1.5 flex gap-2">
                  <Input
                    placeholder="Half"
                    value={variantName}
                    onChange={(e) => setVariantName(e.target.value)}
                  />
                  <Input
                    type="number"
                    className="w-24"
                    value={variantDelta}
                    onChange={(e) => setVariantDelta(Number(e.target.value))}
                  />
                  <Button size="sm" variant="outline" onClick={addVariant}>
                    Add
                  </Button>
                </div>
              </div>

              <div className="border-t pt-3">
                <div className="mb-1.5 text-xs font-medium text-muted-foreground">Add-ons</div>
                {modifierGroups.flatMap((g) =>
                  g.modifiers.map((m) => (
                    <div key={m.id} className="flex items-center justify-between py-1 text-sm">
                      <span>
                        {m.name} · +{m.priceDelta}
                      </span>
                      <Button size="sm" variant="ghost" onClick={() => removeModifier(g.id, m.id)}>
                        Remove
                      </Button>
                    </div>
                  )),
                )}
                <div className="mt-1.5 flex gap-2">
                  <Input
                    placeholder="Extra cheese"
                    value={modifierName}
                    onChange={(e) => setModifierName(e.target.value)}
                  />
                  <Input
                    type="number"
                    className="w-24"
                    value={modifierDelta}
                    onChange={(e) => setModifierDelta(Number(e.target.value))}
                  />
                  <Button size="sm" variant="outline" onClick={addModifier}>
                    Add
                  </Button>
                </div>
              </div>

              <div className="border-t pt-3">
                <div className="mb-1.5 text-xs font-medium text-muted-foreground">
                  Recipe (ingredients consumed per unit sold)
                </div>
                {recipeLines.length === 0 && (
                  <p className="text-xs text-muted-foreground">No ingredients linked yet.</p>
                )}
                {recipeLines.map((l) => (
                  <div key={l.ingredientId} className="flex items-center justify-between py-1 text-sm">
                    <span>
                      {l.ingredientName} · {l.quantity}
                    </span>
                    <Button size="sm" variant="ghost" onClick={() => removeRecipeLine(l.ingredientId)}>
                      Remove
                    </Button>
                  </div>
                ))}
                {ingredients.length > 0 ? (
                  <div className="mt-1.5 flex gap-2">
                    <Select
                      value={recipeIngredientId}
                      onValueChange={(v) => v && setRecipeIngredientId(v)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ingredients.map((i) => (
                          <SelectItem key={i.id} value={i.id}>
                            {i.name} ({i.unit})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      type="number"
                      className="w-24"
                      value={recipeQuantity}
                      onChange={(e) => setRecipeQuantity(Number(e.target.value))}
                    />
                    <Button size="sm" variant="outline" onClick={addRecipeLine}>
                      Add
                    </Button>
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Add ingredients on the Inventory page first.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
