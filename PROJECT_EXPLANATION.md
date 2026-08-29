# Project Explanation (for presentations)

Plain-language explanations of the concepts behind the Room Tidiness
Detector, written for a university presentation or demo — no prior
Computer Vision background assumed.

## 1. What is Computer Vision?

Computer Vision is the field of getting computers to "understand" images
and video the way humans do — recognizing objects, reading scenes,
measuring positions — instead of treating an image as just a grid of
unrelated pixel colors. This project uses Computer Vision to look at a
photo of a room and answer: *what objects are in it, and where are they?*

## 2. Why YOLO?

YOLO ("You Only Look Once") is a family of object-detection models that
look at the whole image in a single pass and directly predict all the
bounding boxes and classes at once, instead of scanning the image in many
separate steps. That makes it fast enough to run in a normal web request
and accurate enough for a small custom dataset, which is why it's a
standard choice for practical, real-time object detection — including
student/portfolio projects like this one. We use Ultralytics' YOLOv8/YOLO11
implementation, which handles training, augmentation, and evaluation with
just a few lines of Python.

## 3. What is object detection?

Object detection is a task that does two things at once for every object
in an image: (1) **classify** what the object is (e.g. "pillow"), and (2)
**localize** it with a bounding box (where it is). This is different from
plain image classification, which only answers "what's the main subject of
this whole image?" without saying where it is or how many there are.

## 4. What is a bounding box?

A rectangle drawn around a detected object, usually described by its
center point plus width and height (the YOLO format used in this project),
or equivalently by its top-left and bottom-right corners. In YOLO label
files, all four numbers are normalized to the 0-1 range so the same label
works regardless of the image's actual pixel resolution.

## 5. What is a confidence score?

A number from 0 to 1 (shown as a percentage) that the model outputs
alongside each detection, representing how sure the model is that (a) an
object is really there and (b) it belongs to the predicted class. A "glass
92%" box means the model is fairly confident; a low-confidence box is more
likely to be a false alarm. This project's `DETECTION_CONFIDENCE` setting
(default 0.25) is the minimum confidence a detection needs to be kept.

## 6. What is IoU (Intersection over Union)?

A way to measure how well two boxes overlap: divide the area where they
overlap by the total area they cover together.

```
IoU = (area of overlap) / (area of union)
```

IoU = 1 means the boxes are identical; IoU = 0 means they don't overlap at
all. This project uses IoU to decide whether a *predicted* box matches a
*ground-truth* box closely enough to count as a correct detection (the
default threshold is IoU ≥ 0.5) — see `training/eval_utils.py`.

## 7. What is Precision?

Of everything the model predicted as "a table" (or any class), what
fraction was actually correct?

```
Precision = True Positives / (True Positives + False Positives)
```

High precision = few false alarms.

## 8. What is Recall?

Of everything that was actually "a table" in the image, what fraction did
the model successfully find?

```
Recall = True Positives / (True Positives + False Negatives)
```

High recall = few missed detections.

There's usually a trade-off: a model tuned to catch everything (high
recall) will also produce more false alarms (lower precision), and vice
versa.

## 9. What is F1 Score?

A single number that balances Precision and Recall (their harmonic mean),
useful when you want one summary metric instead of two:

```
F1 = 2 × Precision × Recall / (Precision + Recall)
```

## 10. What is mAP@50?

**mAP** = mean Average Precision. For each class, "Average Precision" (AP)
summarizes the precision/recall trade-off across every confidence
threshold into one number (the area under the precision-recall curve).
**mAP@50** means this is computed using IoU ≥ 0.50 to decide if a
detection counts as correct. "Mean" AP = the average of that number across
all 5 classes (bed sheet, pillow, table, glass, teacup). This is the
*standard* metric for object detection — not the same thing as plain
classification accuracy, and this project is careful never to mislabel it
as such (see the Model Performance page).

## 11. What is mAP@50-95?

The same idea as mAP@50, but averaged across ten IoU thresholds (0.50,
0.55, 0.60, ... 0.95) instead of just one. It's a stricter, more
comprehensive metric — a model needs to produce *tightly* fitting boxes,
not just roughly-overlapping ones, to score well here. mAP@50-95 is
typically noticeably lower than mAP@50 for the same model.

## 12. How does the model determine whether a room is tidy?

In three stages:

1. **Detection** — YOLO finds every bed sheet, pillow, table, glass and
   teacup in the photo, each with a bounding box and confidence score.
2. **Spatial analysis** (`backend/app/ai/analyzer.py`) — for each object,
   a rule checks whether it's positioned properly. A pillow is "proper" if
   it's on/near the bed sheet; a glass or teacup is "proper" if it's
   on/near the table; the bed sheet and table are "proper" simply if
   they're detected at all (their *absence* is itself the sign of a
   problem — an uncovered bed, a hidden/obstructed table).
3. **Scoring** — each object's status (proper / misplaced / needs
   attention / not detected) contributes a 0-100 sub-score, combined with
   configurable weights (bed sheet 25%, pillow 20%, table 20%, glass 15%,
   teacup 20%) into one overall 0-100 tidiness score, which is then
   bucketed into TIDY (≥80) / MOSTLY TIDY (60-79) / UNORGANIZED (<60).

## 13. How does spatial relationship analysis work?

`backend/app/ai/spatial.py` implements simple geometry on bounding boxes:

- `overlap_ratio(a, b)` — intersection area divided by the *smaller* box's
  area, so a small teacup box sitting inside a large table box scores
  high even though the table is much bigger.
- `center_distance` / `normalized_center_distance` — how far apart two
  boxes' centers are, scaled by the image diagonal so it works at any
  resolution.
- `is_inside(inner, outer)` — true when `overlap_ratio ≥ threshold`.
- `is_near(a, b, ...)` — true when boxes overlap at all, or their centers
  are close relative to the image size.
- `relative_position(a, b)` — a human-readable "above / below / left of /
  right of / overlapping" description used in the explanation text shown
  to the user.

`analyzer.py` uses `is_near` with configurable thresholds
(`NEAR_DISTANCE_RATIO`, `MIN_OVERLAP_RATIO` in `backend/.env`) to decide
proper vs. misplaced for pillow→bed_sheet and glass/teacup→table.

## 14. How is the dataset divided?

Into three non-overlapping splits: **train** (used to update the model's
weights), **validation** (used during/after training to check progress
without touching the test set), and **test** (used exactly once, at the
end, to report the final numbers — the model must never see these images
during training). This project recommends a 70/10/20... actually 70/20/10
train/val/test split by default (configurable), and `training/test.py`
hard-refuses to run if the test split is empty, precisely to prevent
accidentally reporting inflated "accuracy" from images the model has
already seen.

## 15. How does training work?

`training/train.py` starts from a YOLO checkpoint pretrained on a large
general dataset (COCO), then fine-tunes it on our 5 custom classes. Each
epoch: the model predicts boxes on a batch of training images, a loss
function scores how wrong the boxes/classes are, and the optimizer nudges
the model's weights to reduce that loss. After every epoch the model is
also evaluated on the validation split (without updating weights) so you
can watch for overfitting; the checkpoint with the best validation mAP is
saved as `models/best.pt`.

## 16. How is testing performed?

After training finishes, `training/test.py` loads `models/best.pt` and
runs it — one time — against the held-out test images it has never seen.
It computes IoU-matched Precision/Recall/F1 at a fixed confidence
threshold, gets Ultralytics' own mAP@50/mAP@50-95 (which sweeps
confidence internally), builds a confusion matrix, and saves annotated
images showing predicted boxes (red) next to ground-truth boxes (green)
with confidence labels — the results a viva examiner would want to see.

## 17. How is the model integrated into the web application?

The FastAPI backend loads `models/best.pt` once (cached in memory) the
first time `/api/analyze` is called with `DEMO_MODE=false`. It runs YOLO
inference on the uploaded image, passes the detections through the same
spatial-analysis logic described above, draws the annotated image, and
returns a JSON result that the React frontend renders on the Results page.
The exact same `models/best.pt` is what `training/test.py` evaluated, so
the metrics shown on the Model Performance page describe the model that is
actually running — there's no separate "production model" hiding a
different accuracy number.
