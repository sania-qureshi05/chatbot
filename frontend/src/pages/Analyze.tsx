import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, ScanSearch } from "lucide-react";
import UploadDropzone from "@/components/UploadDropzone";
import { analyzeRoom } from "@/api/client";

export default function Analyze() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  function handleFile(selected: File) {
    setFile(selected);
    setError(null);
    setPreview(URL.createObjectURL(selected));
  }

  async function handleAnalyze() {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const result = await analyzeRoom(file);
      navigate(`/results/${result.id}`, { state: { result } });
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      setError(detail || "Analysis failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="mb-1 text-2xl font-extrabold text-ink-800">Analyze Room</h1>
      <p className="mb-8 text-slate-500">Upload a photo of your room and let the model check its tidiness.</p>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {!preview ? (
          <UploadDropzone onFileSelected={handleFile} />
        ) : (
          <div>
            <img src={preview} alt="Selected room" className="mb-4 max-h-96 w-full rounded-xl object-cover" />
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleAnalyze}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-brand-700 disabled:opacity-60"
              >
                {loading ? <Loader2 className="animate-spin" size={18} /> : <ScanSearch size={18} />}
                {loading ? "Analyzing..." : "Analyze Room"}
              </button>
              <button
                onClick={() => {
                  setFile(null);
                  setPreview(null);
                  setError(null);
                }}
                disabled={loading}
                className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
              >
                Choose Different Image
              </button>
            </div>
            {loading && (
              <p className="mt-4 animate-pulse text-sm font-medium text-brand-600">
                Computer Vision is analyzing your room...
              </p>
            )}
          </div>
        )}
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm font-medium text-unorganized">{error}</p>}
      </div>
    </div>
  );
}
