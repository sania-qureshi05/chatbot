"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Decimal fields arrive from the server as strings — see serialize() in
// app/(app)/pos/page.tsx, which JSON round-trips the Prisma result.
type Variant = { id: string; name: string; priceDelta: string };
type Modifier = { id: string; name: string; priceDelta: string };
type ModifierGroup = {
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
  isAvailable: boolean;
  variants: Variant[];
  modifierGroups: ModifierGroup[];
};
export type SerializedCategory = { id: string; name: string };
export type SerializedTable = { id: string; name: string; capacity: number; status: string };
export type SerializedSettings = {
  taxRate: string;
  taxInclusive: boolean;
  serviceChargeRate: string | null;
  cashierDiscountCapPercent: string;
};

type CartLine = {
  id: string;
  menuItemId: string;
  name: string;
  variantId?: string;
  variantName?: string;
  modifierIds: string[];
  modifierNames: string[];
  quantity: number;
  unitPrice: number;
  notes?: string;
};

type Discount = { type: "PERCENTAGE" | "FIXED"; value: number; reason?: string };

const inr = (n: number) => `₹${n.toFixed(2)}`;

/** Client-side preview only, mirroring lib/services/billing.ts's calcTotals with plain
 * numbers (no Decimal — this never touches the DB). The server recomputes the
 * authoritative totals on every create/discount/items call; this is purely so the
 * cart panel doesn't sit blank until a round trip completes. */
function previewTotals(cart: CartLine[], discount: Discount | null, settings: SerializedSettings) {
  const subtotal = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  let discountAmount = 0;
  if (discount) {
    discountAmount = discount.type === "PERCENTAGE" ? (subtotal * discount.value) / 100 : discount.value;
  }
  discountAmount = Math.min(discountAmount, subtotal);
  const taxable = subtotal - discountAmount;
  const taxRate = Number(settings.taxRate);
  const taxAmount = settings.taxInclusive
    ? taxable - taxable / (1 + taxRate / 100)
    : (taxable * taxRate) / 100;
  const serviceChargeRate = Number(settings.serviceChargeRate ?? 0);
  const serviceCharge = (taxable * serviceChargeRate) / 100;
  const raw = settings.taxInclusive ? taxable + serviceCharge : taxable + taxAmount + serviceCharge;
  const total = Math.round(raw);
  const roundOff = total - raw;
  return { subtotal, discountAmount, taxAmount, serviceCharge, roundOff, total };
}

let lineSeq = 0;
function nextLineId() {
  lineSeq += 1;
  return `line-${lineSeq}`;
}

export function PosClient({
  categories,
  items,
  tables,
  settings,
  initialTableId,
}: {
  categories: SerializedCategory[];
  items: SerializedMenuItem[];
  tables: SerializedTable[];
  settings: SerializedSettings;
  initialTableId?: string;
}) {
  const router = useRouter();
  const [orderType, setOrderType] = useState<"DINE_IN" | "TAKEAWAY">(
    initialTableId ? "DINE_IN" : "DINE_IN",
  );
  const [tableId, setTableId] = useState<string | null>(initialTableId ?? null);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(categories[0]?.id ?? null);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [picker, setPicker] = useState<SerializedMenuItem | null>(null);
  const [discount, setDiscount] = useState<Discount | null>(null);
  const [discountModalOpen, setDiscountModalOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const freeTables = tables.filter((t) => t.status === "AVAILABLE" || t.status === "RESERVED");
  const shown = items.filter((it) =>
    query ? it.name.toLowerCase().includes(query.toLowerCase()) : it.categoryId === activeCategoryId,
  );
  const totals = useMemo(() => previewTotals(cart, discount, settings), [cart, discount, settings]);

  function tapItem(item: SerializedMenuItem) {
    if (!item.isAvailable) return;
    if (item.variants.length > 0 || item.modifierGroups.some((g) => g.modifiers.length > 0)) {
      setPicker(item);
    } else {
      addLine(item, null, [], "");
    }
  }

  function addLine(item: SerializedMenuItem, variant: Variant | null, modifiers: Modifier[], note: string) {
    const unitPrice =
      Number(item.basePrice) + Number(variant?.priceDelta ?? 0) + modifiers.reduce((s, m) => s + Number(m.priceDelta), 0);
    setCart((c) => [
      ...c,
      {
        id: nextLineId(),
        menuItemId: item.id,
        name: item.name,
        variantId: variant?.id,
        variantName: variant?.name,
        modifierIds: modifiers.map((m) => m.id),
        modifierNames: modifiers.map((m) => m.name),
        quantity: 1,
        unitPrice,
        notes: note || undefined,
      },
    ]);
    setPicker(null);
  }

  function changeQty(lineId: string, delta: number) {
    setCart((c) =>
      c.map((l) => (l.id === lineId ? { ...l, quantity: l.quantity + delta } : l)).filter((l) => l.quantity > 0),
    );
  }

  async function sendToKitchen() {
    setSending(true);
    setError(null);
    setSuccess(null);

    const createRes = await fetch("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        orderType,
        tableId: orderType === "DINE_IN" ? tableId : undefined,
        items: cart.map((l) => ({
          menuItemId: l.menuItemId,
          variantId: l.variantId,
          modifierIds: l.modifierIds,
          quantity: l.quantity,
          notes: l.notes,
        })),
        notes: notes.trim() || undefined,
      }),
    });
    if (!createRes.ok) {
      const body = await createRes.json();
      setError(body?.error?.message ?? "Could not create the order.");
      setSending(false);
      return;
    }
    const { data: order } = await createRes.json();

    if (discount) {
      const discountRes = await fetch(`/api/orders/${order.id}/discount`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          discountType: discount.type,
          discountValue: discount.value,
          reason: discount.reason,
        }),
      });
      if (!discountRes.ok) {
        const body = await discountRes.json();
        setError(
          `Order saved as a draft, but the discount could not be applied: ${body?.error?.message ?? "unknown error"}`,
        );
        setSending(false);
        return;
      }
    }

    const sendRes = await fetch(`/api/orders/${order.id}/send-to-kitchen`, { method: "POST" });
    if (!sendRes.ok) {
      const body = await sendRes.json();
      setError(`Order saved, but could not be sent to the kitchen: ${body?.error?.message ?? "unknown error"}`);
      setSending(false);
      return;
    }

    setSending(false);
    setSuccess(`Sent to kitchen — Order #${order.id.slice(-6).toUpperCase()}`);
    setCart([]);
    setDiscount(null);
    setNotes("");
    setTableId(null);
    router.refresh();
  }

  return (
    <div className="flex h-[calc(100%-3.5rem)] flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="flex overflow-hidden rounded-lg border text-sm">
          {(["DINE_IN", "TAKEAWAY"] as const).map((t) => (
            <button
              key={t}
              onClick={() => {
                setOrderType(t);
                if (t === "TAKEAWAY") setTableId(null);
              }}
              className={`px-3 py-1.5 ${orderType === t ? "bg-primary text-primary-foreground" : "bg-background"}`}
            >
              {t === "DINE_IN" ? "Dine in" : "Takeaway"}
            </button>
          ))}
        </div>
        {orderType === "DINE_IN" && (
          <Select value={tableId ?? ""} onValueChange={(value) => setTableId(value || null)}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Select table…" />
            </SelectTrigger>
            <SelectContent>
              {freeTables.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name} · {t.capacity} seats{t.status === "RESERVED" ? " (reserved)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Input
          className="ml-auto w-56"
          placeholder="Search menu"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {error && <p className="mb-3 text-sm text-destructive">{error}</p>}
      {success && <p className="mb-3 text-sm text-green-700">{success}</p>}

      <div className="grid min-h-0 flex-1 grid-cols-[140px_1fr_320px] gap-3">
        <div className="space-y-1 overflow-auto">
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setActiveCategoryId(c.id);
                setQuery("");
              }}
              className={`w-full rounded-lg px-3 py-2.5 text-left text-sm ${
                activeCategoryId === c.id && !query
                  ? "bg-primary/10 font-medium text-primary"
                  : "border bg-background text-foreground"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="overflow-auto">
          {shown.length === 0 ? (
            <Card className="p-6 text-center text-sm text-muted-foreground">
              Nothing available in this category right now.
            </Card>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4">
              {shown.map((item) => (
                <button
                  key={item.id}
                  onClick={() => tapItem(item)}
                  disabled={!item.isAvailable}
                  className={`rounded-xl border bg-background p-3 text-left hover:border-primary/50 ${
                    !item.isAvailable ? "opacity-40" : ""
                  }`}
                >
                  <div className="text-sm font-medium leading-tight">{item.name}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {item.isAvailable ? `from ${inr(Number(item.basePrice))}` : "Out of stock"}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <Card className="flex min-h-0 flex-col">
          <div className="border-b px-4 py-3 text-sm font-medium">
            Cart{orderType === "DINE_IN" && tableId ? ` · ${tables.find((t) => t.id === tableId)?.name}` : ""}
          </div>
          <div className="flex-1 overflow-auto px-4">
            {cart.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Add items from the menu.</p>
            ) : (
              cart.map((line) => (
                <div key={line.id} className="border-b py-2.5 last:border-b-0">
                  <div className="flex justify-between text-sm">
                    <div className="flex-1 pr-2">
                      <div className="font-medium">
                        {line.name}
                        {line.variantName && <span className="text-muted-foreground"> · {line.variantName}</span>}
                      </div>
                      {line.modifierNames.length > 0 && (
                        <div className="text-xs text-muted-foreground">+ {line.modifierNames.join(", ")}</div>
                      )}
                      {line.notes && <div className="text-xs text-amber-700">&ldquo;{line.notes}&rdquo;</div>}
                    </div>
                    <div className="font-medium">{inr(line.unitPrice * line.quantity)}</div>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <button
                      onClick={() => changeQty(line.id, -1)}
                      className="flex h-6 w-6 items-center justify-center rounded border"
                    >
                      −
                    </button>
                    <span className="w-5 text-center text-sm">{line.quantity}</span>
                    <button
                      onClick={() => changeQty(line.id, 1)}
                      className="flex h-6 w-6 items-center justify-center rounded border"
                    >
                      +
                    </button>
                    <button
                      onClick={() => setCart((c) => c.filter((x) => x.id !== line.id))}
                      className="ml-auto text-xs text-muted-foreground hover:text-destructive"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="space-y-1 border-t px-4 py-3 text-sm">
            <Row k="Subtotal" v={inr(totals.subtotal)} />
            {discount && (
              <Row
                k={`Discount (${discount.type === "PERCENTAGE" ? discount.value + "%" : "fixed"})`}
                v={`−${inr(totals.discountAmount)}`}
              />
            )}
            <Row
              k={`GST ${settings.taxRate}%${settings.taxInclusive ? " (incl.)" : ""}`}
              v={inr(totals.taxAmount)}
            />
            {Number(settings.serviceChargeRate ?? 0) > 0 && (
              <Row k={`Service charge ${settings.serviceChargeRate}%`} v={inr(totals.serviceCharge)} />
            )}
            <Row k="Round off" v={`${totals.roundOff >= 0 ? "+" : "−"}${inr(Math.abs(totals.roundOff))}`} />
            <div className="flex justify-between border-t pt-1 text-base font-semibold">
              <span>Total</span>
              <span>{inr(totals.total)}</span>
            </div>
            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={cart.length === 0}
                onClick={() => setDiscountModalOpen(true)}
              >
                Discount
              </Button>
              <Input
                className="flex-1 py-1 text-xs"
                placeholder="Order note"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <Button
              className="mt-1 w-full"
              disabled={sending || cart.length === 0 || (orderType === "DINE_IN" && !tableId)}
              onClick={sendToKitchen}
            >
              {sending ? "Sending…" : "Send to kitchen"}
            </Button>
          </div>
        </Card>
      </div>

      {picker && <ItemPicker item={picker} onClose={() => setPicker(null)} onAdd={addLine} />}
      {discountModalOpen && (
        <DiscountModal
          settings={settings}
          discount={discount}
          onClose={() => setDiscountModalOpen(false)}
          onApply={(d) => {
            setDiscount(d);
            setDiscountModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{k}</span>
      <span>{v}</span>
    </div>
  );
}

function ItemPicker({
  item,
  onClose,
  onAdd,
}: {
  item: SerializedMenuItem;
  onClose: () => void;
  onAdd: (item: SerializedMenuItem, variant: Variant | null, modifiers: Modifier[], note: string) => void;
}) {
  const [variant, setVariant] = useState<Variant | null>(item.variants[0] ?? null);
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, string[]>>({});
  const [note, setNote] = useState("");

  function toggleModifier(group: ModifierGroup, modifierId: string) {
    setSelectedByGroup((prev) => {
      const current = prev[group.id] ?? [];
      if (current.includes(modifierId)) {
        return { ...prev, [group.id]: current.filter((id) => id !== modifierId) };
      }
      if (group.maxSelect === 1) {
        return { ...prev, [group.id]: [modifierId] };
      }
      if (current.length >= group.maxSelect) return prev;
      return { ...prev, [group.id]: [...current, modifierId] };
    });
  }

  const allModifiers = item.modifierGroups.flatMap((g) => g.modifiers);
  const selectedModifiers = Object.values(selectedByGroup)
    .flat()
    .map((id) => allModifiers.find((m) => m.id === id))
    .filter((m): m is Modifier => Boolean(m));

  const unmetMinimum = item.modifierGroups.find(
    (g) => (selectedByGroup[g.id]?.length ?? 0) < g.minSelect,
  );

  const unitPrice =
    Number(item.basePrice) +
    Number(variant?.priceDelta ?? 0) +
    selectedModifiers.reduce((s, m) => s + Number(m.priceDelta), 0);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{item.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {item.variants.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs font-medium text-muted-foreground">Size</div>
              <div className="flex flex-wrap gap-2">
                {item.variants.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setVariant(v)}
                    className={`rounded-lg border px-3 py-1.5 text-sm ${
                      variant?.id === v.id ? "border-primary bg-primary/10 text-primary" : ""
                    }`}
                  >
                    {v.name} · {inr(Number(item.basePrice) + Number(v.priceDelta))}
                  </button>
                ))}
              </div>
            </div>
          )}
          {item.modifierGroups
            .filter((g) => g.modifiers.length > 0)
            .map((group) => (
              <div key={group.id}>
                <div className="mb-1.5 text-xs font-medium text-muted-foreground">
                  {group.name}
                  {group.minSelect > 0 && " (required)"}
                </div>
                <div className="flex flex-wrap gap-2">
                  {group.modifiers.map((m) => {
                    const on = (selectedByGroup[group.id] ?? []).includes(m.id);
                    return (
                      <button
                        key={m.id}
                        onClick={() => toggleModifier(group, m.id)}
                        className={`rounded-lg border px-3 py-1.5 text-sm ${
                          on ? "border-primary bg-primary/10 text-primary" : ""
                        }`}
                      >
                        {m.name} +{inr(Number(m.priceDelta))}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          <div className="space-y-1.5">
            <Label htmlFor="item-note">Item note</Label>
            <Input
              id="item-note"
              placeholder="no onion, less spicy…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <Button
            className="w-full"
            disabled={Boolean(unmetMinimum)}
            onClick={() => onAdd(item, variant, selectedModifiers, note)}
          >
            Add · {inr(unitPrice)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DiscountModal({
  settings,
  discount,
  onClose,
  onApply,
}: {
  settings: SerializedSettings;
  discount: Discount | null;
  onClose: () => void;
  onApply: (discount: Discount | null) => void;
}) {
  const [type, setType] = useState<"PERCENTAGE" | "FIXED">(discount?.type ?? "PERCENTAGE");
  const [value, setValue] = useState(discount?.value ?? 10);
  const [reason, setReason] = useState(discount?.reason ?? "");
  const cap = Number(settings.cashierDiscountCapPercent);
  const overCap = type === "PERCENTAGE" && value > cap;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Apply discount</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Percentage discounts above {cap}% require a reason and are audit-logged.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={type} onValueChange={(v) => v && setType(v as "PERCENTAGE" | "FIXED")}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PERCENTAGE">Percentage</SelectItem>
                  <SelectItem value="FIXED">Fixed ₹</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="discount-value">Value</Label>
              <Input
                id="discount-value"
                type="number"
                value={value}
                onChange={(e) => setValue(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="discount-reason">Reason{overCap ? " (required)" : ""}</Label>
            <Input id="discount-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onApply(null)}>
              Remove
            </Button>
            <Button
              className="flex-1"
              disabled={value <= 0 || (overCap && reason.trim().length < 3)}
              onClick={() => onApply({ type, value, reason: reason.trim() || undefined })}
            >
              Apply
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
