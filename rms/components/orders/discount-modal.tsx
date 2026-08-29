"use client";

import { useState } from "react";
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

export type Discount = { type: "PERCENTAGE" | "FIXED"; value: number; reason?: string };

/** Shared by the POS cart (M7) and the Bill screen (M10) — both apply a discount to an
 * order via the same POST /api/orders/:id/discount endpoint, so the entry UI is one
 * component rather than two copies that could drift. */
export function DiscountModal({
  cashierCapPercent,
  discount,
  onClose,
  onApply,
}: {
  cashierCapPercent: number;
  discount: Discount | null;
  onClose: () => void;
  onApply: (discount: Discount | null) => void;
}) {
  const [type, setType] = useState<"PERCENTAGE" | "FIXED">(discount?.type ?? "PERCENTAGE");
  const [value, setValue] = useState(discount?.value ?? 10);
  const [reason, setReason] = useState(discount?.reason ?? "");
  const overCap = type === "PERCENTAGE" && value > cashierCapPercent;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Apply discount</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Percentage discounts above {cashierCapPercent}% require a reason and are audit-logged.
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
