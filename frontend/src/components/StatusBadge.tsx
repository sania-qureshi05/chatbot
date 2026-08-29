import { AlertTriangle, CheckCircle2, TriangleAlert } from "lucide-react";
import type { TidinessStatus } from "@/types";

const STYLES: Record<TidinessStatus, { bg: string; text: string; icon: JSX.Element; label: string }> = {
  TIDY: {
    bg: "bg-tidy",
    text: "text-white",
    icon: <CheckCircle2 size={18} />,
    label: "TIDY",
  },
  MOSTLY_TIDY: {
    bg: "bg-mostly",
    text: "text-white",
    icon: <TriangleAlert size={18} />,
    label: "MOSTLY TIDY",
  },
  UNORGANIZED: {
    bg: "bg-unorganized",
    text: "text-white",
    icon: <AlertTriangle size={18} />,
    label: "UNORGANIZED",
  },
};

export default function StatusBadge({ status, size = "md" }: { status: TidinessStatus; size?: "sm" | "md" | "lg" }) {
  const s = STYLES[status];
  const padding = size === "lg" ? "px-4 py-2 text-base" : size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full font-bold ${s.bg} ${s.text} ${padding} shadow-sm`}>
      {s.icon}
      {s.label}
    </span>
  );
}

export function statusColor(status: TidinessStatus): string {
  return { TIDY: "#22c55e", MOSTLY_TIDY: "#f59e0b", UNORGANIZED: "#ef4444" }[status];
}
