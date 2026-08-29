import { CheckCircle2, CircleHelp, TriangleAlert, XCircle } from "lucide-react";
import type { DetectedObject } from "@/types";

const STATUS_ICON: Record<string, JSX.Element> = {
  proper: <CheckCircle2 className="text-tidy" size={20} />,
  misplaced: <XCircle className="text-unorganized" size={20} />,
  needs_attention: <TriangleAlert className="text-mostly" size={20} />,
  not_detected: <CircleHelp className="text-slate-400" size={20} />,
};

const STATUS_LABEL: Record<string, string> = {
  proper: "Proper",
  misplaced: "Misplaced",
  needs_attention: "Needs Attention",
  not_detected: "Not Detected",
};

function formatLabel(label: string): string {
  return label
    .split("_")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

export default function ObjectChecklist({ objects }: { objects: DetectedObject[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {objects.map((obj) => (
        <li key={obj.label} className="flex items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-3">
            {STATUS_ICON[obj.status]}
            <div>
              <p className="font-medium text-ink-800">{formatLabel(obj.label)}</p>
              {obj.reason && <p className="text-xs text-slate-500">{obj.reason}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm font-semibold text-ink-700">{STATUS_LABEL[obj.status]}</p>
            {obj.status !== "not_detected" && (
              <p className="text-xs text-slate-500">{Math.round(obj.confidence * 100)}%</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
