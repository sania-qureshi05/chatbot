# Room Tidiness Detector

A full-stack, university-level **Computer Vision** project that analyzes a photo
of a room and classifies it as **TIDY**, **MOSTLY TIDY**, or **UNORGANIZED** —
by detecting five objects (bed sheet, pillow, table, glass, teacup) with a
YOLO object-detection model and reasoning about their spatial placement
(e.g. "is the pillow on the bed?", "is the teacup on the table?").

This is not a frontend-only demo: the repository ships a real dataset
structure, a real training/validation/testing pipeline built on Ultralytics
YOLO, real evaluation metrics (precision/recall/F1/mAP + confusion matrix),
and a backend that performs real inference once a model has been trained.
A `DEMO_MODE` exists purely so the UI can be demonstrated before you've
trained on your own data — see [DEMO_MODE](#demo_mode) below for exactly
what that does and does not fake.

---

## Table of contents

- [Project overview](#project-overview)
- [Features](#features)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [Repository layout](#repository-layout)
- [Quick start](#quick-start)
- [Dataset preparation](#dataset-preparation)
- [Training](#training)
- [Validation](#validation)
- [Testing](#testing)
- [Evaluation metrics](#evaluation-metrics)
- [Confusion matrix](#confusion-matrix)
- [Model deployment (using the trained model in the app)](#model-deployment)
- [Running the backend](#running-the-backend)
- [Running the frontend](#running-the-frontend)
- [MongoDB setup](#mongodb-setup)
- [DEMO_MODE](#demo_mode)
- [API reference](#api-reference)
- [Troubleshooting](#troubleshooting)
- [Future improvements](#future-improvements)

---

## Project overview

**Objective**: given a room photo, detect whether these 5 objects are
present and properly placed, then produce an overall tidiness verdict:

| Class | Proper placement example | Misplaced example |
|---|---|---|
| Bed sheet | Covers the bed neatly | Missing / bed uncovered |
| Pillow | On/near the bed sheet | On the floor, far from the bed |
| Table | Visible, uncluttered | — |
| Glass | On/near the table | On the floor |
| Teacup | On/near the table | On the floor |

A weighted score (0-100) is computed from each object's status, and mapped
to TIDY (≥80) / MOSTLY TIDY (60-79) / UNORGANIZED (<60). All weights and
thresholds are configurable (see `backend/.env.example`).

## Features

- Drag-and-drop image upload with JPG/PNG validation (type, size, decodability)
- Real YOLOv8 object detection (Ultralytics) with bounding-box + confidence visualization
- Rule-based spatial-relationship analysis (`backend/app/ai/analyzer.py`, `spatial.py`)
- 0-100 tidiness scoring with configurable class weights and thresholds
- Full training pipeline: dataset validation → train → validate → test → evaluate
- Real Precision / Recall / F1 / mAP@50 / mAP@50-95, per-class breakdown, confusion matrix
- Analysis history persisted to MongoDB (falls back to in-memory store automatically)
- `DEMO_MODE` for demonstrating the UI without a trained model or MongoDB
- Model Performance and Training dashboards in the frontend
- CORS, safe filenames, upload size/type limits, structured error handling throughout

## Architecture

```
                         USER
                          |
                          v
                REACT FRONTEND (Vite)
                          |
                          v
                     FASTAPI BACKEND
                          |
             +------------+-------------+
             v                          v
        YOLO MODEL                  MongoDB
     (models/best.pt)           (analyses, history)
             |
             v
      OBJECT DETECTION
             |
             v
      SPATIAL ANALYSIS  (bed_sheet/pillow/table/glass/teacup relationships)
             |
             v
      TIDINESS SCORING (0-100, weighted)
             |
             v
   TIDY / MOSTLY_TIDY / UNORGANIZED
             |
             v
          RESULTS  ->  saved to MongoDB  ->  History page
```

Training pipeline (offline, run via CLI or the Training page):

```
DATASET (dataset/images, dataset/labels)
   -> check_dataset.py        (validation)
   -> train.py                (YOLO training -> models/best.pt, models/last.pt)
   -> validate.py             (val split metrics)
   -> test.py                 (held-out test split: P/R/F1/mAP, confusion matrix,
                                prediction visualizations)
   -> evaluate.py             (aggregates everything -> results/metrics/model_evaluation.json)
   -> served by GET /api/model/metrics -> Model Performance page
```

## Technology stack

| Layer | Stack |
|---|---|
| Frontend | React, Vite, TypeScript, Tailwind CSS, React Router, Axios, Lucide React, Recharts |
| Backend | Python, FastAPI, Uvicorn, Pydantic, OpenCV, Pillow |
| ML / CV | Ultralytics YOLO, PyTorch, OpenCV, NumPy, Matplotlib, Pandas, scikit-learn |
| Database | MongoDB (via Motor), with an automatic in-memory fallback |

## Repository layout

```
room-tidiness-detector/
├── dataset/                  # YOLO-format dataset (see dataset/README.md)
│   ├── images/{train,val,test}/
│   ├── labels/{train,val,test}/
│   └── data.yaml
├── training/                 # Training/validation/testing/evaluation scripts
│   ├── check_dataset.py
│   ├── generate_synthetic_dataset.py
│   ├── split_dataset.py
│   ├── visualize_dataset.py
│   ├── train.py
│   ├── validate.py
│   ├── test.py
│   ├── create_confusion_matrix.py
│   ├── visualize_predictions.py
│   ├── evaluate.py
│   ├── eval_utils.py / common.py
│   └── README.md
├── models/                   # best.pt / last.pt land here after training (gitignored)
├── backend/                  # FastAPI app
│   └── app/{api,ai,core,db,schemas,services}/
├── frontend/                 # React + Vite app
│   └── src/{pages,components,api,types}/
├── uploads/                  # user-uploaded images (gitignored contents)
├── results/                  # training/validation/testing/prediction artifacts
├── PROJECT_EXPLANATION.md    # concepts explained simply, for presentations
├── VIVA_QUESTIONS.md         # likely viva questions + concise answers
└── README.md                 # this file
```

## Quick start

```bash
# 1. Backend (DEMO_MODE by default — no MongoDB or trained model required)
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000

# 2. Frontend (in a second terminal)
cd frontend
npm install
npm run dev
# open http://localhost:5173
```

That's enough to click through the whole UI in `DEMO_MODE`. To train and
serve a **real** model, continue with the sections below.

## Dataset preparation

Full instructions (folder layout, YOLO label format, annotation tools,
recommended 70/20/10 split, how to validate) are in **[`dataset/README.md`](dataset/README.md)**.
Quick summary:

```
dataset/images/train/room001.jpg   <->   dataset/labels/train/room001.txt
```

Each `.txt` label file has one line per object:

```
class_id x_center y_center width height     # all normalized to 0-1
```

Classes (edit `dataset/data.yaml` to change):

```yaml
names:
  0: bed_sheet
  1: pillow
  2: table
  3: glass
  4: teacup
nc: 5
```

No sample photos are bundled (to avoid licensing issues and keep the repo
small). To smoke-test the whole pipeline before you have a real dataset:

```bash
python training/generate_synthetic_dataset.py --count 40
```

This creates **clearly synthetic** placeholder images (colored rectangles),
never presented as real accuracy — see `dataset/README.md` §5.

Validate any dataset with:

```bash
python training/check_dataset.py
```

## Training

```bash
pip install -r training/requirements-training.txt   # ultralytics, torch, etc.

python training/train.py --model yolov8n.pt --epochs 50 --imgsz 640 --batch 16
```

Flags: `--model`, `--epochs`, `--batch`, `--imgsz`, `--device`, `--data`,
`--patience`, `--name`. Full docs: [`training/README.md`](training/README.md).

Outputs `models/best.pt`, `models/last.pt`, `models/training_summary.json`,
and the full Ultralytics run (loss/precision/recall/mAP curves,
`args.yaml`, ...) under `results/training/<run_name>/`.

## Validation

```bash
python training/validate.py --weights models/best.pt
```

Prints Precision / Recall / mAP@50 / mAP@50-95 on the **validation** split
and saves `results/validation/validation_results.json`.

## Testing

```bash
python training/test.py --weights models/best.pt
```

**Mandatory, separate step** — runs only against `dataset/images/test` /
`dataset/labels/test`, which must never have been used for training or
validation. Computes Precision/Recall/F1 (IoU-matched) and mAP@50/mAP@50-95
(via Ultralytics), a per-class breakdown, a confusion matrix
(`results/testing/confusion_matrix.png`), and annotated prediction images
(`results/predictions/`) showing ground truth (green) vs. predicted (red)
boxes with confidence scores.

Then aggregate everything for the frontend:

```bash
python training/evaluate.py    # writes results/metrics/model_evaluation.json
```

## Evaluation metrics

Reported for object detection (not to be confused with plain
classification accuracy):

- **Precision** = TP / (TP + FP)
- **Recall** = TP / (TP + FN)
- **F1** = 2·P·R / (P + R)
- **mAP@50** — mean Average Precision at IoU = 0.50
- **mAP@50-95** — mean Average Precision averaged over IoU 0.50-0.95

A presentation-friendly **Model Performance Score** is also shown (test
mAP@50, or validation mAP@50 if no test run exists yet) — always labeled
with the real metric underneath it, never presented as a different kind of
number. See `training/README.md` for how these are computed, and
`PROJECT_EXPLANATION.md` for what each one means in plain language.

Per-class precision/recall/mAP@50 (bed sheet, pillow, table, glass, teacup)
are computed from your actual test run — never hard-coded — and shown as a
table + bar chart on the **Model Performance** page.

## Confusion matrix

`training/create_confusion_matrix.py` (also run automatically by `test.py`)
IoU-matches predictions to ground truth on the test split and renders a
class x class matrix, with an extra "background" row/column capturing false
positives (predicted, no matching ground truth) and false negatives (missed
detections). Saved to `results/testing/confusion_matrix.png` and displayed
on the Model Performance page.

## Model deployment

Once `models/best.pt` exists and `DEMO_MODE=false`:

1. `POST /api/analyze` loads `models/best.pt` (cached after first load)
2. Runs YOLO inference → bounding boxes + confidences
3. `backend/app/ai/analyzer.py` computes spatial relationships (`is_inside`,
   `is_near`, `overlap_ratio`, `center_distance`, `relative_position` — in
   `backend/app/ai/spatial.py`) and per-object PROPER/MISPLACED/NEEDS_ATTENTION verdicts
4. A weighted 0-100 tidiness score and TIDY/MOSTLY_TIDY/UNORGANIZED label are computed
5. An annotated image (boxes + labels + confidence) is saved and returned
6. The result is persisted to MongoDB (or the in-memory fallback)

If `models/best.pt` does not exist, `/api/analyze` returns **HTTP 503**
with a clear message instead of fabricating a result (unless `DEMO_MODE=true`).

## Running the backend

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # edit DEMO_MODE, MONGO_URI, thresholds, etc.
uvicorn app.main:app --reload --port 8000
```

- API docs: http://localhost:8000/docs
- Health check: http://localhost:8000/api/health
- Run tests: `pytest backend/tests -q` (works with no MongoDB/model — uses `DEMO_MODE=true`)

For real inference, also install `training/requirements-training.txt`
(Ultralytics/PyTorch) into the same environment.

## Running the frontend

```bash
cd frontend
npm install
cp .env.example .env   # optional: point VITE_API_BASE_URL at a non-default backend
npm run dev
```

Opens on http://localhost:5173, proxying `/api`, `/uploads`, `/results` to
`http://localhost:8000` (see `vite.config.ts`) — set `VITE_API_BASE_URL` if
your backend runs elsewhere. `npm run build` produces a static `dist/`.

## MongoDB setup

Optional locally-run MongoDB:

```bash
docker run -d -p 27017:27017 --name room-tidiness-mongo mongo:7
```

Set in `backend/.env`:

```
DEMO_MODE=false
MONGO_URI=mongodb://localhost:27017
MONGO_DB_NAME=room_tidiness_detector
```

Collections: `analyses` (one doc per `/api/analyze` call), `training_runs`,
`model_metrics` (reserved for future persistence of run history — currently
training/eval results are file-based under `results/` and `models/`, read
directly by the API).

If MongoDB is unreachable, the backend logs a warning and transparently
falls back to an in-memory store — `/api/health`'s `mongo_connected` field
tells you which mode is active. History does not persist across backend
restarts in that fallback.

## DEMO_MODE

```
DEMO_MODE=true   -> /api/analyze returns pre-written, clearly-labeled DEMO DATA
                     (backend/app/ai/demo_data.py). Never touches models/best.pt
                     or requires MongoDB. Every response carries is_demo: true
                     and the frontend renders a visible "DEMO DATA" badge.
                     /api/model/train is disabled (400 error) in this mode.

DEMO_MODE=false  -> /api/analyze requires models/best.pt and performs real
                     YOLO inference + real spatial analysis. Analysis history
                     is written to MongoDB (or the in-memory fallback).
```

Toggle it in `backend/.env` (`DEMO_MODE=true|false`) and restart the
backend. The distinction is enforced in code (`analysis_service.run_analysis`,
`model_service.get_model_metrics`) — DEMO DATA is never silently returned
when `DEMO_MODE=false`, and real metrics are never fabricated when no
trained model/evaluation exists (the API returns `model_available: false`
with an explanatory message instead).

## API reference

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Liveness + demo_mode/mongo/model status |
| POST | `/api/analyze` | Upload an image, get a tidiness analysis |
| GET | `/api/history` | List past analyses |
| GET | `/api/analysis/{id}` | Get one analysis |
| DELETE | `/api/analysis/{id}` | Delete one analysis |
| GET | `/api/model/status` | Dataset + model availability summary |
| GET | `/api/model/metrics` | Precision/Recall/F1/mAP + per-class breakdown |
| GET | `/api/model/classes` | The 5 class names/ids |
| GET | `/api/dataset/status` | Dataset validation summary (same logic as `check_dataset.py`) |
| POST | `/api/model/train` | Start a background training run (disabled in DEMO_MODE) |
| POST | `/api/model/validate` | Start a background validation run |
| POST | `/api/model/test` | Start a background test run |
| GET | `/api/model/training/{training_id}` | Poll status/epoch/log of a background job |

Interactive docs (request/response schemas) at `/docs` once the backend is running.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `/api/analyze` returns 503 "No trained model available" | Run the training pipeline, or set `DEMO_MODE=true` |
| `pip install ultralytics` fails / very slow | Only required for training or `DEMO_MODE=false` inference; the API and frontend run fine in DEMO_MODE without it |
| `check_dataset.py` says `NO DATA` | Add images+labels under `dataset/images/<split>` and `dataset/labels/<split>` — see `dataset/README.md` |
| `train.py` / `validate.py` / `test.py` errors about missing images | You're pointing at an empty split — `test.py` in particular refuses to run against an empty `dataset/images/test` |
| MongoDB connection refused | The app falls back to an in-memory store automatically; check `/api/health`'s `mongo_connected` field. Start Mongo (`docker run ... mongo:7`) to persist history |
| CORS errors in the browser console | Add your frontend origin to `CORS_ORIGINS` in `backend/.env` |
| Frontend can't reach the API | Confirm the backend is running on port 8000, or set `VITE_API_BASE_URL` in `frontend/.env` |
| "File is not a valid image" on upload | The file failed Pillow decode-validation — it may be corrupted or not actually a JPG/PNG despite its extension |

## Future improvements

- Persist training run history to MongoDB's `training_runs`/`model_metrics` collections (currently file-based)
- Multi-object instance disambiguation when several beds/tables appear in one frame
- Active-learning loop: flag low-confidence detections in History for re-annotation
- Support additional object classes (e.g. laundry, trash) via `dataset/data.yaml` + retraining
- Live training progress via WebSocket instead of polling `/api/model/training/{id}`
