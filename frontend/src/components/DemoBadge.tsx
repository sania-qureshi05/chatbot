import { FlaskConical } from "lucide-react";

export default function DemoBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700 ring-1 ring-amber-300">
      <FlaskConical size={14} />
      DEMO DATA — not a real model prediction
    </span>
  );
}
