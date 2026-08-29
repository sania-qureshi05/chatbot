import { useEffect, useRef, useState } from "react";
import { Loader2, PlayCircle, RefreshCw, TestTube2, TriangleAlert } from "lucide-react";
import {
  getDatasetStatus,
  getModelStatus,
  getTrainingProgress,
  startTest,
  startTraining,
  startValidation,
} from "@/api/client";
import type { DatasetStatusResponse, ModelStatusResponse, TrainingProgressResponse } from "@/types";

export default function Training() {
  const [dataset, setDataset] = useState<DatasetStatusResponse | null>(null);
  const [status, setStatus] = useState<ModelStatusResponse | null>(null);
  const [epochs, setEpochs] = useState(50);
  const [job, setJob] = useState<TrainingProgressResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  function refresh() {
    getDatasetStatus().then(setDataset).catch(() => {});
    getModelStatus().then(setStatus).catch(() => {});
  }

  useEffect(() => {
    refresh();
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  function pollJob(trainingId: string) {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(async () => {
      try {
        const progress = await getTrainingProgress(trainingId);
        setJob(progress);
        if (progress.status === "completed" || progress.status === "failed") {
          if (pollRef.current) window.clearInterval(pollRef.current);
          refresh();
        }
      } catch {
        if (pollRef.current) window.clearInterval(pollRef.current);
      }
    }, 2500);
  }

  async function runJob(kind: "train" | "validate" | "test") {
    setBusy(true);
    setError(null);
    try {
      const resp =
        kind === "train"
          ? await startTraining({ model: "yolov8n.pt", epochs, imgsz: 640, batch: 16 })
          : kind === "validate"
          ? await startValidation()
          : await startTest();
      setJob({ training_id: resp.training_id, status: resp.status, epoch: null, total_epochs: null, metrics: {}, log_tail: [], error: null });
      pollJob(resp.training_id);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Could not start job. Is DEMO_MODE disabled on the backend?");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="mb-1 text-2xl font-extrabold text-ink-800">Model Training</h1>
      <p className="mb-8 text-slate-500">
        Kick off training/validation/testing on the backend. Requires <code className="rounded bg-slate-100 px-1">DEMO_MODE=false</code> and
        a prepared dataset (see <code className="rounded bg-slate-100 px-1">training/README.md</code>).
      </p>

      {status?.demo_mode && (
        <div className="mb-6 flex items-center gap-2 rounded-xl bg-amber-50 p-4 text-sm font-medium text-amber-700 ring-1 ring-amber-200">
          <TriangleAlert size={18} /> DEMO_MODE is enabled on the backend — training is disabled. Set{" "}
          <code className="rounded bg-white px-1">DEMO_MODE=false</code> in <code className="rounded bg-white px-1">backend/.env</code> to enable it.
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-2 font-bold text-ink-800">Dataset Status</h3>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Status</dt><dd className="font-semibold">{dataset?.status ?? "loading..."}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Train / Val / Test images</dt><dd className="font-semibold">{dataset ? `${dataset.num_train_images} / ${dataset.num_val_images} / ${dataset.num_test_images}` : "-"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Classes</dt><dd className="font-semibold">{dataset?.num_classes ?? "-"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Issues found</dt><dd className="font-semibold">{dataset?.issues_found ?? "-"}</dd></div>
          </dl>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-2 font-bold text-ink-800">Model Status</h3>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Trained model available</dt><dd className="font-semibold">{status?.model_available ? "Yes" : "No"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Weights path</dt><dd className="truncate pl-4 font-mono text-xs">{status?.weights_path ?? "n/a"}</dd></div>
          </dl>
        </div>
      </div>

      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 font-bold text-ink-800">Run Pipeline</h3>
        <div className="mb-4 flex items-center gap-3">
          <label className="text-sm font-medium text-slate-600">Epochs</label>
          <input
            type="number"
            value={epochs}
            min={1}
            max={500}
            onChange={(e) => setEpochs(Number(e.target.value))}
            className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => runJob("train")}
            disabled={busy || status?.demo_mode}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow hover:bg-brand-700 disabled:opacity-50"
          >
            <PlayCircle size={16} /> Start Training
          </button>
          <button
            onClick={() => runJob("validate")}
            disabled={busy || status?.demo_mode}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={16} /> Validate Model
          </button>
          <button
            onClick={() => runJob("test")}
            disabled={busy || status?.demo_mode}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <TestTube2 size={16} /> Run Test
          </button>
          <a
            href="/performance"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            View Results
          </a>
        </div>
        {error && <p className="mt-3 text-sm font-medium text-unorganized">{error}</p>}
      </div>

      {job && (
        <div className="rounded-2xl border border-slate-200 bg-ink-900 p-5 text-slate-100 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-bold">
              {job.status === "running" && <Loader2 className="animate-spin" size={16} />}
              Job {job.training_id.slice(0, 8)} — {job.status}
            </h3>
            {job.epoch != null && job.total_epochs != null && (
              <span className="text-sm text-slate-300">Epoch {job.epoch} / {job.total_epochs}</span>
            )}
          </div>
          <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/40 p-3 text-xs text-slate-300">
            {job.log_tail.length ? job.log_tail.join("\n") : "Waiting for output..."}
          </pre>
          {job.error && <p className="mt-2 text-sm font-medium text-red-400">{job.error}</p>}
        </div>
      )}
    </div>
  );
}
