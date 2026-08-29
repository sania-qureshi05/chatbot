import { BookOpen, Github, GraduationCap } from "lucide-react";

export default function About() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="mb-1 text-2xl font-extrabold text-ink-800">About This Project</h1>
      <p className="mb-8 text-slate-500">A university-level Computer Vision project.</p>

      <div className="prose prose-slate max-w-none rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p>
          <strong>Room Tidiness Detector</strong> is a full-stack computer vision system that determines whether a
          room is <strong>TIDY</strong>, <strong>MOSTLY TIDY</strong>, or <strong>UNORGANIZED</strong> by detecting
          five object classes — bed sheet, pillow, table, glass, and teacup — and analyzing their spatial
          relationships (e.g. is the pillow on the bed, or is the teacup on the table).
        </p>
        <p>
          The system combines a YOLO object-detection model (trained via the Ultralytics framework on a
          custom-annotated dataset) with a rule-based spatial-reasoning layer that turns raw bounding boxes into a
          human-readable tidiness score.
        </p>
        <h3>Project components</h3>
        <ul>
          <li>React + TypeScript + Tailwind frontend</li>
          <li>FastAPI backend with MongoDB-backed analysis history (with a DEMO_MODE / in-memory fallback)</li>
          <li>A full training pipeline: dataset validation, training, validation, testing, and evaluation</li>
          <li>Confusion matrix, per-class metrics, and prediction visualizations</li>
        </ul>
        <p>
          See the root <code>README.md</code> for setup instructions, <code>PROJECT_EXPLANATION.md</code> for the
          concepts behind the project (Computer Vision, YOLO, IoU, precision/recall, mAP), and{" "}
          <code>VIVA_QUESTIONS.md</code> for likely viva questions and answers.
        </p>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
          <GraduationCap className="mx-auto mb-2 text-brand-600" size={24} />
          <p className="text-sm font-semibold text-ink-800">University Project</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
          <BookOpen className="mx-auto mb-2 text-brand-600" size={24} />
          <p className="text-sm font-semibold text-ink-800">Full Documentation</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
          <Github className="mx-auto mb-2 text-brand-600" size={24} />
          <p className="text-sm font-semibold text-ink-800">Open Source Stack</p>
        </div>
      </div>
    </div>
  );
}
