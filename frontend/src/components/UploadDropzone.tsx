import { UploadCloud } from "lucide-react";
import { useCallback, useRef, useState } from "react";

const ACCEPTED = ["image/jpeg", "image/jpg", "image/png"];
const MAX_MB = 10;

export default function UploadDropzone({
  onFileSelected,
}: {
  onFileSelected: (file: File) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      if (!ACCEPTED.includes(file.type)) {
        setError("Unsupported file type. Please upload a JPG or PNG image.");
        return;
      }
      if (file.size > MAX_MB * 1024 * 1024) {
        setError(`File is too large. Maximum size is ${MAX_MB} MB.`);
        return;
      }
      setError(null);
      onFileSelected(file);
    },
    [onFileSelected]
  );

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition ${
          dragging ? "border-brand-500 bg-brand-50" : "border-slate-300 bg-slate-50 hover:border-brand-300"
        }`}
      >
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-brand-600">
          <UploadCloud size={28} />
        </span>
        <p className="font-semibold text-ink-800">Drag & Drop your room image here</p>
        <p className="my-2 text-sm text-slate-500">or</p>
        <button
          onClick={() => inputRef.current?.click()}
          className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-brand-700"
        >
          Choose File
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <p className="mt-4 text-xs text-slate-400">Supports: JPG, JPEG, PNG (Max {MAX_MB}MB)</p>
      </div>
      {error && <p className="mt-2 text-sm font-medium text-unorganized">{error}</p>}
    </div>
  );
}
