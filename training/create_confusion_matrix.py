#!/usr/bin/env python3
"""Build a class-confusion matrix from a trained model's predictions on the
test split, compared against ground-truth labels via IoU matching.

Includes a "background" row/column: predictions with no matching ground
truth box count against `background` (false positives), and ground-truth
boxes with no matching prediction count against `background` (false
negatives / missed detections).

Usage:
    python training/create_confusion_matrix.py --weights models/best.pt --split test
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DEFAULT_DATA_YAML, MODELS_DIR, RESULTS_DIR, ensure_dir, list_images, load_data_yaml, parse_yolo_label_line, save_json
from eval_utils import Box, match_boxes, yolo_to_box

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np


def run_predictions(weights: Path, images: list[Path], conf: float, imgsz: int, device: str | None):
    from ultralytics import YOLO

    model = YOLO(str(weights))
    predictions = {}
    for image_path in images:
        result = model.predict(source=str(image_path), conf=conf, imgsz=imgsz, device=device, verbose=False)[0]
        img_w, img_h = result.orig_shape[1], result.orig_shape[0]
        boxes = []
        for b in result.boxes:
            x0, y0, x1, y1 = b.xyxy[0].tolist()
            boxes.append(Box(int(b.cls[0]), x0, y0, x1, y1, float(b.conf[0])))
        predictions[image_path.stem] = (boxes, img_w, img_h)
    return predictions


def load_gt(label_path: Path, img_w: int, img_h: int) -> list[Box]:
    if not label_path.exists():
        return []
    boxes = []
    for line in label_path.read_text(encoding="utf-8").splitlines():
        parsed = parse_yolo_label_line(line)
        if parsed:
            class_id, xc, yc, w, h = parsed
            boxes.append(yolo_to_box(class_id, xc, yc, w, h, img_w, img_h))
    return boxes


def generate_confusion_matrix(
    weights: Path,
    data: str,
    split: str = "test",
    conf: float = 0.25,
    iou_threshold: float = 0.5,
    imgsz: int = 640,
    device: str | None = None,
    out_path: Path | None = None,
    predictions: dict | None = None,
) -> dict:
    """Compute and save a confusion matrix. Returns the matrix as a dict.

    If `predictions` (image_stem -> (boxes, img_w, img_h)) is already
    available (e.g. computed once by test.py), pass it in to avoid running
    inference twice.
    """
    cfg = load_data_yaml(data)
    images_dir = {"train": cfg.train_images, "val": cfg.val_images, "test": cfg.test_images}[split]
    labels_dir = {"train": cfg.train_labels, "val": cfg.val_labels, "test": cfg.test_labels}[split]
    images = list_images(images_dir)
    if not images:
        raise FileNotFoundError(f"no images found in {images_dir}")

    if predictions is None:
        predictions = run_predictions(weights, images, conf, imgsz, device)

    names = cfg.names
    class_ids = sorted(names)
    n = len(class_ids) + 1  # +1 for "background"
    bg_index = n - 1
    matrix = np.zeros((n, n), dtype=int)  # rows = ground truth, cols = predicted

    for image_path in images:
        preds, img_w, img_h = predictions[image_path.stem]
        gt_boxes = load_gt(labels_dir / f"{image_path.stem}.txt", img_w, img_h)
        result = match_boxes(gt_boxes, preds, iou_threshold)

        for gt, pred in result.true_positives:
            matrix[gt.class_id][pred.class_id] += 1
        for gt, pred in result.misclassified:
            matrix[gt.class_id][pred.class_id] += 1
        for pred in result.false_positives:
            matrix[bg_index][pred.class_id] += 1
        for gt in result.false_negatives:
            matrix[gt.class_id][bg_index] += 1

    labels = [names[c] for c in class_ids] + ["background"]

    fig, ax = plt.subplots(figsize=(8, 7))
    im = ax.imshow(matrix, cmap="Blues")
    ax.set_xticks(range(n))
    ax.set_yticks(range(n))
    ax.set_xticklabels(labels, rotation=45, ha="right")
    ax.set_yticklabels(labels)
    ax.set_xlabel("Predicted")
    ax.set_ylabel("Ground Truth")
    ax.set_title(f"Confusion Matrix — {split} split (IoU >= {iou_threshold})")
    for i in range(n):
        for j in range(n):
            value = matrix[i, j]
            if value > 0:
                ax.text(j, i, str(value), ha="center", va="center",
                         color="white" if value > matrix.max() / 2 else "black")
    fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
    fig.tight_layout()

    out_path = out_path or (RESULTS_DIR / "testing" / "confusion_matrix.png")
    ensure_dir(out_path.parent)
    fig.savefig(out_path, dpi=150)
    plt.close(fig)

    payload = {"labels": labels, "matrix": matrix.tolist(), "split": split, "iou_threshold": iou_threshold}
    save_json(out_path.with_suffix(".json"), payload)
    return payload


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate a confusion matrix from test-set predictions")
    parser.add_argument("--weights", default=str(MODELS_DIR / "best.pt"))
    parser.add_argument("--data", default=str(DEFAULT_DATA_YAML))
    parser.add_argument("--split", default="test", choices=["train", "val", "test"])
    parser.add_argument("--conf", type=float, default=0.25)
    parser.add_argument("--iou-threshold", type=float, default=0.5)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--device", default=None)
    parser.add_argument("--out", default=str(RESULTS_DIR / "testing" / "confusion_matrix.png"))
    args = parser.parse_args()

    weights = Path(args.weights)
    if not weights.exists():
        print(f"ERROR: model weights not found at {weights}. Run training/train.py first.")
        return 1

    try:
        import ultralytics  # noqa: F401
    except ImportError:
        print("ERROR: ultralytics is not installed. Run: pip install ultralytics torch")
        return 1

    try:
        payload = generate_confusion_matrix(
            weights, args.data, args.split, args.conf, args.iou_threshold, args.imgsz, args.device, Path(args.out)
        )
    except FileNotFoundError as exc:
        print(f"ERROR: {exc}. Test dataset not provided.")
        return 1

    print(f"Confusion matrix saved to {args.out}")
    print(f"Labels: {payload['labels']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
