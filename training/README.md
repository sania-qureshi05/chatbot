# Training Pipeline — Room Tidiness Detector

Scripts here take a YOLO-format dataset (see `dataset/README.md`) all the
way through training, validation, testing and evaluation, producing the
artifacts the FastAPI backend and React frontend read.

## Install training dependencies

```bash
pip install -r training/requirements-training.txt
```

This is separate from `backend/requirements.txt` because Ultralytics/PyTorch
are heavy and are not needed to just run the web app in `DEMO_MODE=true` or
to serve inference off an already-trained `models/best.pt`.

## Pipeline order

```
1. python training/check_dataset.py           # validate dataset structure/labels
2. python training/visualize_dataset.py        # sanity-check annotations visually
3. python training/train.py --epochs 50        # train, writes models/best.pt + last.pt
4. python training/validate.py                 # evaluate on val split
5. python training/test.py                     # evaluate on held-out test split (mandatory)
6. python training/create_confusion_matrix.py  # (also run automatically by test.py)
7. python training/visualize_predictions.py    # (also run automatically by test.py)
8. python training/evaluate.py                 # aggregate everything into one metrics file
```

Steps 6 and 7 are run automatically as part of `test.py`; the standalone
scripts exist so you can re-run just the visualization or just the
confusion matrix (e.g. at a different confidence/IoU threshold) without
re-running inference from scratch each time... actually they do re-run
inference — see "Notes" below.

## No dataset yet? Smoke-test with synthetic data

```bash
python training/generate_synthetic_dataset.py --count 40
python training/check_dataset.py
python training/train.py --model yolov8n.pt --epochs 3 --device cpu
python training/test.py
python training/evaluate.py
```

This exercises every script end-to-end in a few minutes on CPU. The
resulting metrics are meaningless (synthetic colored rectangles, not real
rooms) and are marked `DEMO DATA` — replace the dataset with real annotated
room photos before trusting any number.

## Scripts

| Script | Purpose |
|---|---|
| `check_dataset.py` | Validates structure, labels, class ids, box ranges, duplicates. |
| `generate_synthetic_dataset.py` | Creates a small synthetic dataset for pipeline smoke-testing. |
| `split_dataset.py` | Randomly splits a flat folder of images+labels into train/val/test. |
| `visualize_dataset.py` | Draws sample ground-truth boxes + class distribution chart. |
| `train.py` | Trains YOLO via Ultralytics; copies `best.pt`/`last.pt` into `models/`. |
| `validate.py` | Runs Ultralytics validation on the val split. |
| `test.py` | Runs inference on the held-out test split, computes P/R/F1/mAP, confusion matrix, saves annotated predictions. **Never touches train/val images.** |
| `create_confusion_matrix.py` | IoU-matched confusion matrix (with a "background" row/col for FP/FN), can be re-run standalone at a different `--split`/`--conf`. |
| `visualize_predictions.py` | Ground-truth (green) vs. predicted (red) boxes with confidence, for a handful of test images. |
| `evaluate.py` | Aggregates dataset stats + train/val/test results into `results/metrics/model_evaluation.json`, which the backend serves directly. |
| `eval_utils.py` / `common.py` | Shared IoU-matching and data.yaml-loading helpers — not run directly. |

## Command-line options for `train.py`

| Flag | Default | Meaning |
|---|---|---|
| `--model` | `yolov8n.pt` | Base/pretrained weights to start from (any Ultralytics detection checkpoint) |
| `--data` | `dataset/data.yaml` | Path to dataset config |
| `--epochs` | `50` | Training epochs |
| `--imgsz` | `640` | Input image size |
| `--batch` | `16` | Batch size |
| `--device` | auto | `cpu`, `0`, `0,1`, ... |
| `--patience` | `20` | Early-stopping patience |
| `--name` | `room_tidiness` | Run name under `results/training/` |

## Outputs

```
results/training/<run_name>/    # Ultralytics run: weights/, PR curves, loss curves, args.yaml, ...
results/validation/             # validate.py output + validation_results.json
results/testing/                # test.py output: confusion_matrix.png/.json, test_report.json
results/predictions/            # visualize_predictions.py: GT vs. predicted boxes per test image
results/metrics/                # evaluate.py: model_evaluation.json (single source of truth for the API)
results/dataset_samples/        # visualize_dataset.py sample images
results/class_distribution.png  # visualize_dataset.py class histogram
models/best.pt, models/last.pt  # copied here by train.py; best.pt is what the backend loads
models/training_summary.json    # copied here by train.py
```

## Notes

- `test.py` refuses to run if `dataset/images/test` is empty — testing on
  training/validation images would silently overstate accuracy, which this
  project treats as a hard error rather than a warning.
- Metrics come from two complementary sources: Ultralytics' own `val()`
  (confidence-threshold-swept Precision/Recall/mAP@50/mAP@50-95) and this
  project's own IoU-matching in `eval_utils.py` (fixed-confidence
  Precision/Recall/F1, and the confusion matrix). Both are saved so you can
  cite whichever your course expects.
- Nothing in `training/` talks to MongoDB or FastAPI — it only reads/writes
  files under `dataset/`, `models/`, and `results/`. The backend simply
  reads those files back.
