import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, ImageOff, Loader2, Trash2 } from "lucide-react";
import { deleteAnalysis, getHistory, resolveMediaUrl } from "@/api/client";
import type { AnalysisRecord } from "@/types";
import StatusBadge from "@/components/StatusBadge";

export default function History() {
  const [items, setItems] = useState<AnalysisRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function load() {
    setLoading(true);
    getHistory(100)
      .then(setItems)
      .catch(() => setError("Could not load analysis history."))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function handleDelete(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    try {
      await deleteAnalysis(id);
    } catch {
      load();
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="mb-1 text-2xl font-extrabold text-ink-800">Analysis History</h1>
      <p className="mb-8 text-slate-500">All previously analyzed rooms.</p>

      {loading && (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-brand-600" size={28} />
        </div>
      )}

      {error && <p className="text-unorganized">{error}</p>}

      {!loading && !error && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center text-slate-500">
          No analyses yet.{" "}
          <Link to="/analyze" className="font-semibold text-brand-600 hover:underline">
            Analyze your first room
          </Link>
          .
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const img = resolveMediaUrl(item.annotated_image_path || item.image_path);
          return (
            <div key={item.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="h-40 bg-slate-100">
                {img ? (
                  <img src={img} alt="Room" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-slate-300">
                    <ImageOff size={28} />
                  </div>
                )}
              </div>
              <div className="p-4">
                <div className="mb-2 flex items-center justify-between">
                  <StatusBadge status={item.status} size="sm" />
                  <span className="text-sm font-bold text-ink-800">{Math.round(item.overall_score)}/100</span>
                </div>
                <p className="mb-3 text-xs text-slate-400">
                  {new Date(item.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                  {item.is_demo && <span className="ml-2 font-semibold text-amber-600">DEMO</span>}
                </p>
                <div className="flex gap-2">
                  <Link
                    to={`/results/${item.id}`}
                    state={{ result: item }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-ink-700 hover:bg-slate-200"
                  >
                    <Eye size={14} /> View Details
                  </Link>
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="inline-flex items-center justify-center rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-unorganized hover:bg-red-100"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
