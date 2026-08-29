import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BedDouble,
  Brain,
  ClipboardCheck,
  Eye,
  History as HistoryIcon,
  ListChecks,
  Percent,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { getHistory } from "@/api/client";
import type { AnalysisRecord } from "@/types";
import RoomIllustration from "@/components/RoomIllustration";
import StatusBadge from "@/components/StatusBadge";

function timeAgo(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function Home() {
  const [recent, setRecent] = useState<AnalysisRecord[]>([]);

  useEffect(() => {
    getHistory(4)
      .then(setRecent)
      .catch(() => setRecent([]));
  }, []);

  return (
    <div>
      {/* Hero */}
      <section className="bg-ink-900">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_1.1fr_0.9fr] lg:items-center">
          {/* Left: copy */}
          <div>
            <div className="mb-5 flex items-center gap-2">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white">
                <BedDouble size={22} />
              </span>
              <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
                ROOM TIDINESS <span className="text-brand-400">DETECTOR</span>
              </h1>
            </div>
            <p className="mb-5 max-w-md text-slate-300">
              AI-powered Computer Vision for intelligent room organization analysis.
            </p>
            <div className="mb-6 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400 ring-1 ring-emerald-500/30">
                <Eye size={14} /> Computer Vision
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/10 px-3 py-1 text-xs font-semibold text-brand-300 ring-1 ring-brand-500/30">
                <Brain size={14} /> Deep Learning
              </span>
            </div>
            <p className="mb-6 text-sm text-slate-400">
              Upload an image of your room and let AI check if it's tidy or unorganized.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/analyze"
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-900/40 hover:bg-brand-500"
              >
                <UploadCloud size={18} /> Upload Image
              </Link>
              <Link
                to="/history"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-800"
              >
                <HistoryIcon size={18} /> View History
              </Link>
              <Link
                to="/performance"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-800"
              >
                <Percent size={18} /> Model Performance
              </Link>
            </div>
          </div>

          {/* Center: illustration */}
          <div className="relative">
            <RoomIllustration className="w-full rounded-2xl shadow-2xl" />
            <div className="absolute right-4 top-4">
              <StatusBadge status="TIDY" />
            </div>
          </div>

          {/* Right: recent analyses */}
          <div className="rounded-2xl bg-ink-800 p-4 ring-1 ring-white/10">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold text-white">Recent Analyses</h3>
              <Link to="/history" className="text-xs font-semibold text-brand-400 hover:underline">
                View All
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                No analyses yet — upload a room image to get started.
              </p>
            ) : (
              <ul className="space-y-2">
                {recent.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 rounded-xl bg-ink-700 p-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {item.status === "TIDY" ? "Tidy Room" : item.status === "MOSTLY_TIDY" ? "Mostly Tidy Room" : "Unorganized Room"}
                      </p>
                      <p className="text-xs text-slate-400">{timeAgo(item.created_at)}</p>
                    </div>
                    <StatusBadge status={item.status} size="sm" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Features / How it works / Tech stack */}
      <section className="mx-auto grid max-w-7xl gap-6 px-4 py-12 sm:px-6 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="mb-4 flex items-center gap-2 font-bold text-ink-800">
            <ListChecks className="text-brand-600" size={20} /> Features
          </h3>
          <ul className="space-y-2 text-sm text-slate-600">
            <li>Detects tidiness of the room</li>
            <li>Checks key objects: Bed Sheet, Pillow, Table, Glass, Teacup</li>
            <li>AI / Deep Learning powered (YOLO object detection)</li>
            <li>Provides confidence score</li>
            <li>History of all analyses</li>
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="mb-4 flex items-center gap-2 font-bold text-ink-800">
            <ShieldCheck className="text-brand-600" size={20} /> How It Works
          </h3>
          <ol className="space-y-4 text-sm text-slate-600">
            <li className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                <UploadCloud size={16} />
              </span>
              <span>
                <b className="text-ink-800">Upload</b> a room image
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                <Brain size={16} />
              </span>
              <span>
                <b className="text-ink-800">AI analyzes</b> objects & arrangement
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                <ClipboardCheck size={16} />
              </span>
              <span>
                <b className="text-ink-800">Get result</b>: tidy or unorganized
              </span>
            </li>
          </ol>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="mb-4 font-bold text-ink-800">Tech Stack</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="mb-1 font-semibold text-ink-700">Frontend</p>
              <p className="text-slate-500">React, Vite, TypeScript, Tailwind</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="mb-1 font-semibold text-ink-700">Backend</p>
              <p className="text-slate-500">FastAPI, Uvicorn, Pydantic</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="mb-1 font-semibold text-ink-700">AI / ML</p>
              <p className="text-slate-500">YOLO, PyTorch, OpenCV</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="mb-1 font-semibold text-ink-700">Database</p>
              <p className="text-slate-500">MongoDB</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
