import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Lightbulb, Loader2 } from "lucide-react";
import { getAnalysis, resolveMediaUrl } from "@/api/client";
import type { AnalysisResult } from "@/types";
import StatusBadge from "@/components/StatusBadge";
import ObjectChecklist from "@/components/ObjectChecklist";
import ConfidenceBar from "@/components/ConfidenceBar";
import DemoBadge from "@/components/DemoBadge";

const STATUS_MESSAGE: Record<string, string> = {
  TIDY: "Great! Your room looks tidy.",
  MOSTLY_TIDY: "Not bad — a few things could be improved.",
  UNORGANIZED: "Your room seems unorganized.",
};

export default function Results() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation() as { state?: { result?: AnalysisResult } };
  const [result, setResult] = useState<AnalysisResult | null>(location.state?.result ?? null);
  const [loading, setLoading] = useState(!location.state?.result);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (result || !id) return;
    setLoading(true);
    getAnalysis(id)
      .then(setResult)
      .catch(() => setError("Could not load this analysis."))
      .finally(() => setLoading(false));
  }, [id, result]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="animate-spin text-brand-600" size={32} />
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <AlertCircle className="mx-auto mb-3 text-unorganized" size={36} />
        <p className="font-medium text-ink-700">{error || "Analysis not found."}</p>
        <Link to="/analyze" className="mt-4 inline-block text-brand-600 hover:underline">
          Analyze another image
        </Link>
      </div>
    );
  }

  const imageUrl = resolveMediaUrl(result.annotated_image_path || result.image_path);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Link to="/analyze" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-brand-600">
        <ArrowLeft size={16} /> Analyze another image
      </Link>

      {result.is_demo && (
        <div className="mb-4">
          <DemoBadge />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {imageUrl ? (
            <img src={imageUrl} alt="Analyzed room" className="w-full object-cover" />
          ) : (
            <div className="flex h-64 items-center justify-center bg-slate-100 text-slate-400">No image preview</div>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-1 flex items-center justify-between">
              <StatusBadge status={result.status} size="lg" />
              <span className="text-3xl font-extrabold text-ink-800">
                {Math.round(result.overall_score)}<span className="text-base font-medium text-slate-400">/100</span>
              </span>
            </div>
            <p className="mb-5 text-sm text-slate-500">{STATUS_MESSAGE[result.status]}</p>
            <ConfidenceBar label="Confidence Score" value={result.confidence} status={result.status} />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="mb-2 font-bold text-ink-800">Detected Objects</h3>
            <ObjectChecklist objects={result.objects} />
          </div>
        </div>
      </div>

      {(result.issues.length > 0 || result.recommendations.length > 0) && (
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {result.issues.length > 0 && (
            <div className="rounded-2xl border border-red-100 bg-red-50 p-6">
              <h3 className="mb-3 flex items-center gap-2 font-bold text-red-700">
                <AlertCircle size={18} /> Issues Found
              </h3>
              <ul className="list-inside list-disc space-y-1 text-sm text-red-700">
                {result.issues.map((issue, i) => (
                  <li key={i}>{issue}</li>
                ))}
              </ul>
            </div>
          )}
          {result.recommendations.length > 0 && (
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-6">
              <h3 className="mb-3 flex items-center gap-2 font-bold text-emerald-700">
                <Lightbulb size={18} /> Recommendations
              </h3>
              <ul className="list-inside list-disc space-y-1 text-sm text-emerald-700">
                {result.recommendations.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="mt-8 text-center">
        <Link
          to="/analyze"
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow hover:bg-brand-700"
        >
          Analyze Another Image
        </Link>
      </div>
    </div>
  );
}
