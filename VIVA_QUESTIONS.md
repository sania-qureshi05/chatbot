# Viva Questions & Answers

Likely questions from a university viva/defense for this project, with
concise answers. See `PROJECT_EXPLANATION.md` for longer explanations of
the underlying concepts.

## Project scope & design

**Q: What problem does this project solve?**
A: It automatically judges whether a room is tidy from a single photo, by
detecting 5 objects (bed sheet, pillow, table, glass, teacup) and checking
whether each is in its expected place (e.g. pillow on the bed, teacup on
the table), then combining that into a 0-100 score and a TIDY / MOSTLY
TIDY / UNORGANIZED verdict.

**Q: Why these 5 object classes specifically?**
A: They give a good mix of "surface" objects (bed sheet, table) whose mere
presence indicates order, and "placed" objects (pillow, glass, teacup)
whose *position relative to a surface* indicates order — enough variety to
demonstrate both detection and spatial reasoning without needing a huge
dataset.

**Q: Why not just train a classifier that outputs TIDY/UNTIDY directly?**
A: A single end-to-end classifier would be a black box — it couldn't
explain *why* a room is untidy, and would need a much larger, more
diverse labeled dataset (thousands of whole-room photos per label) to
generalize. Detecting individual objects and reasoning about their
positions needs far fewer training images per concept, and produces an
explainable result ("glass is misplaced") instead of just a label.

**Q: What is the system architecture?**
A: React/Vite/TypeScript frontend → FastAPI backend → Ultralytics YOLO
model for detection → a rule-based spatial-analysis layer → a weighted
scoring function → MongoDB (or in-memory fallback) for history. See the
"Architecture" diagram in `README.md`.

## Dataset & annotation

**Q: What format is the dataset in, and why?**
A: YOLO format — one `.txt` label file per image, one line per object:
`class_id x_center y_center width height`, all normalized 0-1. It's the
format Ultralytics YOLO (and most modern detectors) expect directly, and
it's simple enough to validate/generate/visualize with plain Python (see
`training/check_dataset.py`).

**Q: How is the dataset split, and why does it matter?**
A: 70% train / 20% validation / 10% test by default (configurable). Train
updates the model's weights; validation checks progress during/after
training without leaking into the reported final metric; test is used
exactly once, at the end, on images the model has never seen in any form,
so the reported Precision/Recall/mAP are honest. `training/test.py`
refuses to run against an empty test split for this reason.

**Q: How do you validate that a dataset is correctly formatted?**
A: `training/check_dataset.py` checks every split for: missing
images/labels, malformed label lines, class IDs outside the valid range,
boxes outside the normalized [0,1] range, and duplicate filenames across
splits, then prints a clear per-class count report and a READY / NO DATA /
ISSUES FOUND verdict.

**Q: What if I don't have a real dataset to demo with?**
A: `training/generate_synthetic_dataset.py` creates a small set of
clearly-synthetic placeholder images (colored rectangles standing in for
the 5 classes) with correct YOLO labels, purely so the whole pipeline
(check → train → validate → test → evaluate) can be exercised end-to-end.
Every number produced from it is labeled DEMO DATA / SYNTHETIC and is
never presented as real accuracy.

## Model & training

**Q: Which model architecture did you use, and why?**
A: Ultralytics YOLO (default YOLOv8n — the "nano" variant), because it's
small enough to train quickly on limited hardware/data while still being a
modern, accurate one-stage detector, and Ultralytics' Python API handles
training, augmentation, validation and export with very little
boilerplate. The base model is configurable via `--model` (any Ultralytics
detection checkpoint works).

**Q: How does transfer learning factor in?**
A: Training starts from COCO-pretrained weights (`yolov8n.pt`) rather than
random initialization, so the model already knows general visual features
(edges, textures, common object shapes) and only needs to adapt to our 5
specific classes — this needs far less data and time than training from
scratch.

**Q: What hyperparameters can be tuned, and how?**
A: `--epochs`, `--imgsz`, `--batch`, `--device`, `--patience` (early
stopping) via `training/train.py`'s CLI flags, or the same via the
Training page's "Start Training" form (which shells out to the same
script). See `training/README.md`.

**Q: How do you know the model isn't overfitting?**
A: By comparing validation metrics (computed each epoch on data not used
for weight updates) against training loss, and — more importantly — by
the final, separate test-set evaluation. If test metrics were far worse
than validation metrics, that would be a sign of overfitting to the
validation set through repeated tuning; keeping test untouched until the
very end guards against that.

## Evaluation metrics

**Q: What's the difference between Precision and Recall here?**
A: Precision asks "of the boxes the model drew, how many were actually
correct?" (fewer false alarms = higher precision). Recall asks "of the
objects that were actually there, how many did the model find?" (fewer
missed objects = higher recall). Formulas and worked examples are in
`PROJECT_EXPLANATION.md` §7-8.

**Q: What is mAP and why is it the primary metric instead of "accuracy"?**
A: Plain classification "accuracy" doesn't make sense for object
detection because an image can contain zero, one, or many objects at
arbitrary positions — there's no single "correct class" for the whole
image to compare against. mAP (mean Average Precision) instead summarizes
how well the model's confidence-ranked detections match ground truth
across all confidence thresholds and all classes, which is why it's the
field-standard metric. This project explicitly labels mAP as mAP (never as
"accuracy") everywhere it's displayed.

**Q: What does IoU ≥ 0.5 mean in your confusion matrix / mAP@50?**
A: A predicted box only counts as matching a ground-truth box if their
Intersection-over-Union is at least 0.5 (they overlap by at least 50% of
their combined area, roughly). It's the standard threshold for "close
enough" — mAP@50-95 additionally checks stricter thresholds up to 0.95.

**Q: How is the confusion matrix built for an object-detection task
(there's no single fixed number of "rows" like a normal classifier)?**
A: `training/create_confusion_matrix.py` IoU-matches every predicted box
to the closest unused ground-truth box (greedy, highest-confidence
predictions first). A same-class match above the IoU threshold is a true
positive; a match with the wrong class is a class confusion; a prediction
with no matching ground truth is a false positive (counted against a
"background" column); a ground-truth box with no matching prediction is a
false negative (counted against a "background" row).

## Spatial reasoning & scoring

**Q: How do you decide if an object is "properly placed"?**
A: Each non-surface object (pillow, glass, teacup) is checked against its
expected "anchor" object (pillow→bed_sheet, glass/teacup→table) using
`is_near()`, which is true if their bounding boxes overlap at all, or
their centers are within a configurable distance relative to the image
size. Surface objects (bed_sheet, table) are judged "proper" simply by
being detected — their absence is itself the informative signal (e.g. no
bed sheet detected suggests an uncovered/messy bed).

**Q: Why use a rule-based layer instead of training the model to output
tidiness directly?**
A: It's explainable (each verdict comes with a plain-English reason),
tunable without retraining (thresholds live in `backend/.env`, not model
weights), and needs far less labeled data — we only need bounding boxes,
not thousands of hand-labeled "tidy/untidy" scenes.

**Q: How is the final 0-100 score computed?**
A: Each object gets a sub-score based on its status (proper=100,
misplaced=35, needs_attention=30, not_detected=55 — a deliberately
ambiguous middle value since "absent" isn't necessarily "bad"). These are
combined with per-class weights (bed sheet 25%, pillow 20%, table 20%,
glass 15%, teacup 20%, all configurable and summing to 1.0) into one 0-100
score, then bucketed: ≥80 TIDY, 60-79 MOSTLY TIDY, <60 UNORGANIZED
(thresholds also configurable).

## Engineering / system design

**Q: What happens if no model has been trained yet?**
A: With `DEMO_MODE=false`, `/api/analyze` returns HTTP 503 with a clear
message instead of guessing. The Model Performance and Training pages show
"No trained model available. Run training first." instead of any number.
Setting `DEMO_MODE=true` switches to clearly-labeled example data for
demoing the UI.

**Q: What happens if MongoDB isn't available?**
A: The backend catches the connection failure at startup, logs a warning,
and transparently falls back to an in-memory store with the same
interface — the app keeps working, just without history surviving a
restart. `/api/health`'s `mongo_connected` field reports which mode is
active.

**Q: How is a long-running training job handled without blocking the API?**
A: `POST /api/model/train` launches `training/train.py` as a background
subprocess (`backend/app/services/job_runner.py`) and immediately returns
a `training_id`; the frontend polls `GET /api/model/training/{id}` for
status/epoch/log output. The CLI and the API run the literal same script,
so results are always consistent between the two.

**Q: How do you validate uploaded images are safe?**
A: Extension allowlist (jpg/jpeg/png), file-size limit (10 MB default),
UUID-based safe filenames (never trusting the client's filename), and a
Pillow `Image.verify()` decode check to reject corrupted files or files
that merely *look* like images by extension.

**Q: What would you improve given more time?**
A: See "Future improvements" in `README.md` — persisting training-run
history to MongoDB, handling multiple instances of the same object class
more robustly, active learning from low-confidence detections, and
streaming live training progress over WebSocket instead of polling.
