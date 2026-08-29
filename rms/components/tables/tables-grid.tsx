"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getStatusToken } from "@/lib/status";
import type { listTableSections } from "@/lib/services/tables";

type Section = Awaited<ReturnType<typeof listTableSections>>[number];
type Table = Section["tables"][number];

const TABLE_STATUSES = ["AVAILABLE", "OCCUPIED", "BILLING", "RESERVED"] as const;

export function TablesGrid({ initialSections }: { initialSections: Section[] }) {
  const router = useRouter();
  const [sections, setSections] = useState(initialSections);
  const [activeSectionId, setActiveSectionId] = useState<string | "all">("all");
  const [addTableOpen, setAddTableOpen] = useState(false);
  const [addSectionOpen, setAddSectionOpen] = useState(false);
  const [manageSectionsOpen, setManageSectionsOpen] = useState(false);
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/table-sections");
    if (res.ok) {
      const body = await res.json();
      setSections(body.data);
    }
    router.refresh();
  }

  const allTables = sections.flatMap((s) => s.tables);
  const shown =
    activeSectionId === "all"
      ? allTables
      : (sections.find((s) => s.id === activeSectionId)?.tables ?? []);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          onClick={() => setActiveSectionId("all")}
          className={`rounded-full border px-3 py-1.5 text-sm ${
            activeSectionId === "all"
              ? "border-transparent bg-primary text-primary-foreground"
              : "bg-background"
          }`}
        >
          All <span className="opacity-70">{allTables.length}</span>
        </button>
        {sections.map((s) => (
          <button
            key={s.id}
            onClick={() => setActiveSectionId(s.id)}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              activeSectionId === s.id
                ? "border-transparent bg-primary text-primary-foreground"
                : "bg-background"
            }`}
          >
            {s.name} <span className="opacity-70">{s.tables.length}</span>
          </button>
        ))}
        <div className="ml-auto flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setManageSectionsOpen(true)}
            disabled={sections.length === 0}
          >
            Manage sections
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAddSectionOpen(true)}>
            Add section
          </Button>
          <Button size="sm" onClick={() => setAddTableOpen(true)} disabled={sections.length === 0}>
            Add table
          </Button>
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="py-14 text-center text-sm text-muted-foreground">
          {sections.length === 0
            ? "No sections yet — add one to start setting up tables."
            : "No tables in this section yet."}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {shown.map((table) => {
            const token = getStatusToken(table.status);
            return (
              <button
                key={table.id}
                data-testid="table-card"
                data-table-id={table.id}
                data-table-status={table.status}
                onClick={() =>
                  table.status === "AVAILABLE"
                    ? router.push(`/pos?tableId=${table.id}`)
                    : setSelectedTable(table)
                }
                className="rounded-xl border-2 p-4 text-left transition-transform hover:-translate-y-0.5"
                style={{ background: token.bg, borderColor: token.fg + "33" }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xl font-semibold" style={{ color: token.fg }}>
                    {table.name}
                  </span>
                  <span className="text-xs" style={{ color: token.fg }}>
                    {table.capacity} seats
                  </span>
                </div>
                <div className="mt-2 text-xs font-medium" style={{ color: token.fg }}>
                  {token.label}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-5 flex gap-4 text-xs text-muted-foreground">
        {TABLE_STATUSES.map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded" style={{ background: getStatusToken(s).fg }} />
            {getStatusToken(s).label}
          </span>
        ))}
      </div>

      {addSectionOpen && (
        <AddSectionDialog
          onClose={() => setAddSectionOpen(false)}
          onCreated={async () => {
            setAddSectionOpen(false);
            await refresh();
          }}
        />
      )}

      {manageSectionsOpen && (
        <ManageSectionsDialog
          sections={sections}
          onClose={() => setManageSectionsOpen(false)}
          onChanged={refresh}
        />
      )}

      {addTableOpen && (
        <AddTableDialog
          sections={sections}
          onClose={() => setAddTableOpen(false)}
          onCreated={async () => {
            setAddTableOpen(false);
            await refresh();
          }}
        />
      )}

      {selectedTable && (
        <TableDetailDialog
          table={selectedTable}
          onClose={() => {
            setSelectedTable(null);
            setError(null);
          }}
          error={error}
          setError={setError}
          onChanged={async () => {
            setSelectedTable(null);
            setError(null);
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function AddSectionDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    const res = await fetch("/api/table-sections", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    setSaving(false);
    if (!res.ok) {
      const body = await res.json();
      setError(body?.error?.message ?? "Could not create section.");
      return;
    }
    onCreated();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add section</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="section-name">Name</Label>
            <Input
              id="section-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Patio"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={!name.trim() || saving} onClick={submit}>
            Save section
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ManageSectionsDialog({
  sections,
  onClose,
  onChanged,
}: {
  sections: Section[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [names, setNames] = useState<Record<string, string>>(
    Object.fromEntries(sections.map((s) => [s.id, s.name])),
  );
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  async function rename(sectionId: string) {
    setSavingId(sectionId);
    setError(null);
    const res = await fetch(`/api/table-sections/${sectionId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: names[sectionId] }),
    });
    setSavingId(null);
    if (!res.ok) {
      const body = await res.json();
      setError(body?.error?.message ?? "Could not rename section.");
      return;
    }
    await onChanged();
  }

  async function remove(sectionId: string) {
    setSavingId(sectionId);
    setError(null);
    const res = await fetch(`/api/table-sections/${sectionId}`, { method: "DELETE" });
    setSavingId(null);
    if (!res.ok) {
      const body = await res.json();
      setError(body?.error?.message ?? "Could not remove section.");
      return;
    }
    await onChanged();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Manage sections</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {sections.map((s) => (
            <div key={s.id} className="flex items-center gap-2">
              <Input
                value={names[s.id] ?? s.name}
                onChange={(e) => setNames((prev) => ({ ...prev, [s.id]: e.target.value }))}
              />
              <Button
                size="sm"
                variant="outline"
                disabled={savingId === s.id || !names[s.id]?.trim() || names[s.id] === s.name}
                onClick={() => rename(s.id)}
              >
                Save
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={savingId === s.id || s.tables.length > 0}
                onClick={() => remove(s.id)}
                title={s.tables.length > 0 ? "Move or remove this section's tables first" : undefined}
              >
                Remove
              </Button>
            </div>
          ))}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AddTableDialog({
  sections,
  onClose,
  onCreated,
}: {
  sections: Section[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [sectionId, setSectionId] = useState(sections[0]?.id ?? "");
  const [name, setName] = useState("");
  const [capacity, setCapacity] = useState(4);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    const res = await fetch("/api/tables", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sectionId, name, capacity }),
    });
    setSaving(false);
    if (!res.ok) {
      const body = await res.json();
      setError(body?.error?.message ?? "Could not create table.");
      return;
    }
    onCreated();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add table</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Section</Label>
            <Select value={sectionId} onValueChange={(value) => value && setSectionId(value)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sections.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="table-name">Name</Label>
            <Input
              id="table-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="T12"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="table-capacity">Capacity</Label>
            <Input
              id="table-capacity"
              type="number"
              min={1}
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value))}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button
            className="w-full"
            disabled={!name.trim() || !sectionId || saving}
            onClick={submit}
          >
            Save table
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TableDetailDialog({
  table,
  onClose,
  onChanged,
  error,
  setError,
}: {
  table: Table;
  onClose: () => void;
  onChanged: () => void;
  error: string | null;
  setError: (e: string | null) => void;
}) {
  const [status, setStatus] = useState<string>(table.status);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(table.name);
  const [capacity, setCapacity] = useState(table.capacity);
  const [detailsSaving, setDetailsSaving] = useState(false);

  async function apply() {
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/tables/${table.id}/status`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status, reason: reason.trim() || undefined }),
    });
    setSaving(false);
    if (!res.ok) {
      const body = await res.json();
      setError(body?.error?.message ?? "Could not update status.");
      return;
    }
    onChanged();
  }

  async function saveDetails() {
    setDetailsSaving(true);
    setError(null);
    const res = await fetch(`/api/tables/${table.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, capacity }),
    });
    setDetailsSaving(false);
    if (!res.ok) {
      const body = await res.json();
      setError(body?.error?.message ?? "Could not update table.");
      return;
    }
    onChanged();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{table.name}</DialogTitle>
          <DialogDescription>
            {table.capacity} seats · currently {getStatusToken(table.status).label}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="table-edit-name">Name</Label>
                <Input id="table-edit-name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="table-edit-capacity">Capacity</Label>
                <Input
                  id="table-edit-capacity"
                  type="number"
                  min={1}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                />
              </div>
            </div>
            <Button
              variant="outline"
              disabled={
                detailsSaving || !name.trim() || (name === table.name && capacity === table.capacity)
              }
              onClick={saveDetails}
            >
              Save
            </Button>
          </div>
          <div className="space-y-1.5 border-t pt-3">
            <Label>New status</Label>
            <Select value={status} onValueChange={(value) => value && setStatus(value)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TABLE_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {getStatusToken(s).label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="override-reason">Reason</Label>
            <Input
              id="override-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Required only for a manual override, e.g. a walk-out"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={saving || status === table.status} onClick={apply}>
            Apply status
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
