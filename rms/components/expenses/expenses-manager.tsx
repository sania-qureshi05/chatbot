"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type SerializedExpense = {
  id: string;
  category: string;
  amount: string;
  note: string | null;
  expenseDate: string;
};

const PRESET_CATEGORIES = ["Rent", "Utilities", "Salaries", "Misc"];
const inr = (v: string) => `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function ExpensesManager({ initialExpenses }: { initialExpenses: SerializedExpense[] }) {
  const router = useRouter();
  const [expenses, setExpenses] = useState(initialExpenses);
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<SerializedExpense | null>(null);

  const categories = ["ALL", ...new Set(expenses.map((e) => e.category))];
  const shown = categoryFilter === "ALL" ? expenses : expenses.filter((e) => e.category === categoryFilter);
  const total = shown.reduce((sum, e) => sum + Number(e.amount), 0);

  async function refresh() {
    const res = await fetch("/api/expenses");
    if (res.ok) setExpenses((await res.json()).data);
    router.refresh();
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {categories.map((c) => (
          <button
            key={c}
            onClick={() => setCategoryFilter(c)}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              categoryFilter === c ? "border-transparent bg-primary text-primary-foreground" : "bg-background"
            }`}
          >
            {c === "ALL" ? "All" : c}
          </button>
        ))}
        <Button size="sm" className="ml-auto" onClick={() => setAddOpen(true)}>
          Add expense
        </Button>
      </div>

      <div className="mb-3 text-sm text-muted-foreground">
        {shown.length} expenses · total {inr(String(total))}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Date</th>
              <th className="px-4 py-2.5 font-medium">Category</th>
              <th className="px-4 py-2.5 font-medium">Note</th>
              <th className="px-4 py-2.5 font-medium">Amount</th>
              <th className="px-4 py-2.5 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  No expenses yet.
                </td>
              </tr>
            ) : (
              shown.map((e) => (
                <tr key={e.id} className="border-b last:border-0">
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted-foreground">
                    {new Date(e.expenseDate).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-4 py-2.5 font-medium">{e.category}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{e.note ?? "—"}</td>
                  <td className="px-4 py-2.5">{inr(e.amount)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(e)}>
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await fetch(`/api/expenses/${e.id}`, { method: "DELETE" });
                          await refresh();
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {(addOpen || editing) && (
        <ExpenseDialog
          expense={editing}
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
    </div>
  );
}

function ExpenseDialog({
  expense,
  onClose,
  onSaved,
}: {
  expense: SerializedExpense | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [category, setCategory] = useState(expense?.category ?? PRESET_CATEGORIES[0]);
  const [amount, setAmount] = useState(expense ? Number(expense.amount) : 0);
  const [note, setNote] = useState(expense?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    const body = { category, amount, note: note || undefined };
    const res = expense
      ? await fetch(`/api/expenses/${expense.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        })
      : await fetch("/api/expenses", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not save expense.");
      return;
    }
    onSaved();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{expense ? "Edit expense" : "Add expense"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="exp-category">Category</Label>
            <Input
              id="exp-category"
              list="expense-categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
            <datalist id="expense-categories">
              {PRESET_CATEGORIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exp-amount">Amount (₹)</Label>
            <Input
              id="exp-amount"
              type="number"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exp-note">Note</Label>
            <Input id="exp-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={!category.trim() || amount <= 0 || saving} onClick={submit}>
            Save expense
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
