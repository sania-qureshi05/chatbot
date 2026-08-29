import type { TidinessStatus } from "@/types";
import { statusColor } from "./StatusBadge";

export default function ConfidenceBar({
  label,
  value,
  status,
}: {
  label: string;
  value: number; // 0-1
  status?: TidinessStatus;
}) {
  const pct = Math.round(value * 100);
  const color = status ? statusColor(status) : "#7c3aed";
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="font-bold text-ink-800">{pct}%</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
