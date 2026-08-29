import { useEffect, useState } from "react";
import { Loader2, TriangleAlert } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getModelMetrics, getModelStatus, resolveMediaUrl } from "@/api/client";
import type { ModelMetricsResponse, ModelStatusResponse } from "@/types";
import DemoBadge from "@/components/DemoBadge";

function MetricCard({ label, value, suffix = "%" }: { label: string; value: number | null | undefined; suffix?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-extrabold text-brand-700">
        {value == null ? "n/a" : `${(value * 100).toFixed(1)}${suffix}`}
      </p>
    </div>
  );
}

export default function ModelPerformance() {
  const [status, setStatus] = useState<ModelStatusResponse | null>(null);
  const [metrics, setMetrics] = useState<ModelMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getModelStatus(), getModelMetrics()])
      .then(([s, m]) => {
        setStatus(s);
        setMetrics(m);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="animate-spin text-brand-600" size={32} />
      </div>
    );
  }

  const hasMetrics = metrics && (metrics.model_available || metrics.is_demo_data);
  const classRows = metrics
    ? Object.entries(metrics.per_class).map(([name, m]) => ({
        name,
        precision: m.precision != null ? Math.round(m.precision * 100) : 0,
        recall: m.recall != null ? Math.round((m.recall ?? 0) * 100) : 0,
        map50: m.map50 != null ? Math.round((m.map50 ?? 0) * 100) : 0,
      }))
    : [];

  const confusionMatrixUrl = resolveMediaUrl("results/testing/confusion_matrix.png");

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-ink-800">Model Performance</h1>
        {metrics?.is_demo_data && <DemoBadge />}
      </div>
      <p className="mb-8 text-slate-500">Dataset, training configuration and evaluation metrics for the current model.</p>

      {/* Dataset & Model info */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="mb-3 font-bold text-ink-800">Dataset</h3>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Training images</dt><dd className="font-semibold">{status?.num_train_images ?? "n/a"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Validation images</dt><dd className="font-semibold">{status?.num_val_images ?? "n/a"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Testing images</dt><dd className="font-semibold">{status?.num_test_images ?? "n/a"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Number of classes</dt><dd className="font-semibold">{status?.num_classes ?? "n/a"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Dataset status</dt><dd className="font-semibold">{status?.dataset_status ?? "n/a"}</dd></div>
          </dl>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="mb-3 font-bold text-ink-800">Model</h3>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Model type</dt><dd className="font-semibold">YOLO (Ultralytics)</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Model available</dt><dd className="font-semibold">{status?.model_available ? "Yes" : "No"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Training epochs</dt><dd className="font-semibold">{(metrics?.training as any)?.epochs ?? "n/a"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Image size</dt><dd className="font-semibold">{(metrics?.training as any)?.imgsz ?? "n/a"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Batch size</dt><dd className="font-semibold">{(metrics?.training as any)?.batch ?? "n/a"}</dd></div>
          </dl>
        </div>
      </div>

      {!hasMetrics ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <TriangleAlert className="text-amber-500" size={32} />
          <p className="font-semibold text-ink-800">No trained model available. Run training first.</p>
          <p className="max-w-md text-sm text-slate-500">
            See <code className="rounded bg-slate-100 px-1 py-0.5">training/README.md</code> — run{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5">check_dataset.py</code>,{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5">train.py</code>,{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5">test.py</code>, then{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5">evaluate.py</code>.
          </p>
        </div>
      ) : (
        <>
          {/* Performance cards */}
          <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            <MetricCard label="Precision" value={metrics!.precision} />
            <MetricCard label="Recall" value={metrics!.recall} />
            <MetricCard label="F1 Score" value={metrics!.f1} />
            <MetricCard label="mAP@50" value={metrics!.map50} />
            <MetricCard label="mAP@50-95" value={metrics!.map50_95} />
          </div>
          <p className="mb-8 -mt-4 text-xs text-slate-400">
            mAP (mean Average Precision) is the standard object-detection metric — it is not the same thing as
            ordinary classification accuracy.
          </p>

          {/* Class-wise performance */}
          {classRows.length > 0 && (
            <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="mb-4 font-bold text-ink-800">Class-wise Performance</h3>
              <div className="mb-6 h-72 w-full">
                <ResponsiveContainer>
                  <BarChart data={classRows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} unit="%" />
                    <Tooltip />
                    <Bar dataKey="precision" fill="#7c3aed" name="Precision %" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="recall" fill="#22c55e" name="Recall %" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-4">Class</th>
                      <th className="py-2 pr-4">Precision</th>
                      <th className="py-2 pr-4">Recall</th>
                      <th className="py-2 pr-4">mAP@50</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classRows.map((row) => (
                      <tr key={row.name} className="border-b border-slate-100">
                        <td className="py-2 pr-4 font-medium capitalize">{row.name.replace("_", " ")}</td>
                        <td className="py-2 pr-4">{row.precision}%</td>
                        <td className="py-2 pr-4">{row.recall}%</td>
                        <td className="py-2 pr-4">{row.map50}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Confusion matrix */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="mb-4 font-bold text-ink-800">Confusion Matrix</h3>
            {confusionMatrixUrl && !metrics?.is_demo_data ? (
              <img src={confusionMatrixUrl} alt="Confusion matrix" className="mx-auto max-w-full rounded-lg" />
            ) : (
              <p className="text-sm text-slate-500">
                {metrics?.is_demo_data
                  ? "Confusion matrix is only generated from a real test run — not available in DEMO_MODE."
                  : "Run training/test.py to generate results/testing/confusion_matrix.png."}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
