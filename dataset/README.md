# Dataset — Room Tidiness Detector

This project ships with **no real training images**. The folders below are
scaffolding so you can drop in your own annotated photos and immediately run
the training pipeline. Nothing in `results/` should be trusted as a real
accuracy number until you have trained on your own data — see
`training/README.md` and the root `README.md` ("DEMO_MODE") for how the
project makes that distinction explicit.

## 1. Folder structure

```
dataset/
├── images/
│   ├── train/      # ~70% of your images
│   ├── val/        # ~20% of your images
│   └── test/       # ~10% of your images (NEVER used for training)
├── labels/
│   ├── train/
│   ├── val/
│   └── test/
└── data.yaml       # class list + paths, read by every training/ script
```

Every image needs a label file with the **same base filename**, in the
matching split folder:

```
dataset/images/train/room001.jpg
dataset/labels/train/room001.txt
```

If `room001.jpg` truly contains none of the 5 target classes, you may still
ship an **empty** `room001.txt` file (zero bytes) — `check_dataset.py` treats
that as a valid "background" image, not an error.

## 2. Classes

| ID | Class     | Notes                                   |
|----|-----------|------------------------------------------|
| 0  | bed_sheet | The sheet/cover on a bed                |
| 1  | pillow    | Any pillow/cushion                      |
| 2  | table     | Table / desk / nightstand surface       |
| 3  | glass     | Drinking glass                          |
| 4  | teacup    | Teacup / mug / coffee cup               |

Classes are defined in `data.yaml` under `names:` — edit that file (and keep
`nc:` in sync) if you add/rename/remove classes. Every script in `training/`
reads classes from `data.yaml`, not from a hard-coded list.

## 3. YOLO annotation format

One `.txt` file per image. One line per object:

```
class_id x_center y_center width height
```

- `class_id` — integer index into `names` in `data.yaml` (0-4 by default)
- `x_center, y_center, width, height` — **normalized 0-1**, i.e.
  `x_center = pixel_x_center / image_width`, `height = pixel_height / image_height`
- Space-separated, one object per line, no header row

Example — a pillow near the left side of a 1000x800 image, roughly
200x150px, centered at (300, 250):

```
1 0.300 0.3125 0.200 0.1875
```

A full example label file for a room photo with a bed sheet, two pillows and
a table:

```
0 0.512 0.430 0.610 0.380
1 0.290 0.250 0.140 0.110
1 0.430 0.245 0.140 0.110
2 0.780 0.700 0.300 0.250
```

### Annotation tools

Any tool that can export YOLO-format `.txt` labels works: [LabelImg](https://github.com/HumanSignal/labelImg),
[CVAT](https://www.cvat.ai/), [Roboflow](https://roboflow.com/), or
[Label Studio](https://labelstud.io/). Export as "YOLO" format and point the
export at the matching `images/<split>` / `labels/<split>` folders.

## 4. Recommended split

70% train / 20% val / 10% test is the default assumption throughout the
docs, but nothing enforces it — you can use any ratio you want, you just
place files into the three split folders yourself. If you have a single
flat folder of annotated images and want an automatic random split, use:

```
python training/split_dataset.py --source /path/to/flat_dataset \
    --train 0.7 --val 0.2 --test 0.1
```

(see `training/README.md`). Keep the **test** split completely untouched by
training/validation — `training/test.py` refuses to run against
`images/train` or `images/val` for exactly this reason.

## 5. Sample / demo data

No sample photos are bundled in this repository (to keep it small and avoid
licensing issues). If you want a few images to smoke-test the pipeline
before you have a real dataset, run:

```
python training/generate_synthetic_dataset.py --count 30
```

This draws simple synthetic "room" images with colored rectangles standing
in for bed sheets/pillows/tables/glasses/teacups, with correct YOLO labels,
so you can exercise `check_dataset.py`, `train.py`, `validate.py`, `test.py`
end-to-end. **These synthetic images are clearly not real rooms** — replace
them with your own photos before trusting any metric produced from them.
Any metrics computed from this synthetic set are labeled `DEMO DATA` /
`SYNTHETIC` everywhere they are displayed, never as real accuracy.

## 6. Validating your dataset

Before training, always run:

```
python training/check_dataset.py
```

It reports image/label counts per split, per-class counts, and flags
missing labels, missing images, malformed lines, out-of-range class IDs,
out-of-range coordinates, and duplicate filenames across splits.
