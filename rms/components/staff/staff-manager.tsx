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

type RoleName = "OWNER" | "MANAGER" | "CASHIER" | "WAITER" | "KITCHEN";
export type SerializedStaff = {
  id: string;
  name: string;
  email: string | null;
  role: RoleName;
  isActive: boolean;
};

const OWNER_ROLES: RoleName[] = ["OWNER", "MANAGER", "CASHIER", "WAITER", "KITCHEN"];
const MANAGER_ROLES: RoleName[] = ["CASHIER", "WAITER", "KITCHEN"];

export function StaffManager({
  initialStaff,
  currentRole,
}: {
  initialStaff: SerializedStaff[];
  currentRole: RoleName;
}) {
  const router = useRouter();
  const [staff, setStaff] = useState(initialStaff);
  const [addOpen, setAddOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdPassword, setCreatedPassword] = useState<{ email: string; password: string } | null>(
    null,
  );

  async function refresh() {
    const res = await fetch("/api/staff");
    if (res.ok) setStaff((await res.json()).data);
    router.refresh();
  }

  async function toggleActive(user: SerializedStaff) {
    setError(null);
    const res = await fetch(`/api/staff/${user.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isActive: !user.isActive }),
    });
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not update this account.");
      return;
    }
    await refresh();
  }

  return (
    <div>
      {error && <p className="mb-3 text-sm text-destructive">{error}</p>}
      {createdPassword && (
        <div className="mb-3 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
          Account created for <b>{createdPassword.email}</b>. Temporary password:{" "}
          <span className="font-mono">{createdPassword.password}</span> — share it with them directly;
          there&apos;s no email delivery configured yet.
        </div>
      )}

      <div className="mb-3 flex justify-end">
        <Button size="sm" onClick={() => setAddOpen(true)}>
          Add staff
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Name</th>
              <th className="px-4 py-2.5 font-medium">Email</th>
              <th className="px-4 py-2.5 font-medium">Role</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {staff.map((u) => (
              <tr key={u.id} className="border-b last:border-0">
                <td className="px-4 py-2.5 font-medium">{u.name}</td>
                <td className="px-4 py-2.5 text-muted-foreground">{u.email}</td>
                <td className="px-4 py-2.5">
                  <span className="inline-flex rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                    {u.role}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  {u.isActive ? (
                    <span className="text-xs font-medium text-green-700">Active</span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Inactive</span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-right">
                  <Button size="sm" variant="ghost" onClick={() => toggleActive(u)}>
                    {u.isActive ? "Deactivate" : "Reactivate"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {addOpen && (
        <AddStaffDialog
          allowedRoles={currentRole === "OWNER" ? OWNER_ROLES : MANAGER_ROLES}
          onClose={() => setAddOpen(false)}
          onCreated={async (email, password) => {
            setAddOpen(false);
            setCreatedPassword({ email, password });
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function AddStaffDialog({
  allowedRoles,
  onClose,
  onCreated,
}: {
  allowedRoles: RoleName[];
  onClose: () => void;
  onCreated: (email: string, password: string) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<RoleName>(allowedRoles[0]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    const res = await fetch("/api/staff", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, email, role }),
    });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json())?.error?.message ?? "Could not create account.");
      return;
    }
    const { data } = await res.json();
    onCreated(data.email, data.temporaryPassword);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add staff account</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="staff-name">Name</Label>
            <Input id="staff-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="staff-email">Email</Label>
            <Input id="staff-email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select value={role} onValueChange={(v) => v && setRole(v as RoleName)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allowedRoles.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={!name.trim() || !email.trim() || saving} onClick={submit}>
            Create account
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
