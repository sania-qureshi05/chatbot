"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getVisibleNavGroups } from "@/components/layout/nav-config";
import { LogoutButton } from "@/components/layout/logout-button";
import type { RoleName } from "@/lib/generated/prisma/enums";

export function Sidebar({
  role,
  restaurantName,
  userName,
}: {
  role: RoleName;
  restaurantName: string;
  userName: string;
}) {
  const pathname = usePathname();
  const groups = getVisibleNavGroups(role);

  return (
    <aside className="flex h-screen w-56 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground">
      <div className="border-b px-4 py-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary font-bold text-primary-foreground">
            {restaurantName.charAt(0)}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold leading-tight">{restaurantName}</div>
            <div className="truncate text-xs text-muted-foreground">
              {role === "OWNER" ? "Owner" : "Manager"} &middot; {userName.split(" ")[0]}
            </div>
          </div>
        </div>
      </div>
      <nav className="flex-1 overflow-auto py-2">
        {groups.map((group) => (
          <div key={group.label || "root"} className="mb-2 px-2">
            {group.label && (
              <div className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </div>
            )}
            {group.items.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              const Icon = item.icon;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm ${
                    active
                      ? "bg-primary/10 font-medium text-primary"
                      : "text-sidebar-foreground hover:bg-sidebar-accent"
                  }`}
                >
                  <Icon size={16} />
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="border-t p-2">
        <LogoutButton />
      </div>
    </aside>
  );
}
