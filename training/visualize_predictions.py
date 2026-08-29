#!/usr/bin/env python3
"""Draw ground-truth vs. predicted bounding boxes side-by-side (and overlaid)
for test-set images, with class names and confidence scores.

Outputs: results/predictions/<image_stem>.jpg

Usage:
    python training/visualize_predictions.py --weights models/best.pt --split test --limit 20
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DEFAULT_DATA_YAML, MODELS_DIR, RESULTS_DIR, ensure_dir, list_images, load_data_yaml, parse_yolo_label_line
from eval_utils import Box, yolo_to_box

from PIL import Image, ImageDraw, ImageFont

GT_COLOR = (46, 204, 113)     # green
PRED_COLOR = (231, 76, 60)    # red


def draw(image: Image.Image, gt_boxes: list[Box], pred_boxes: list[Box], names: dict[int, str]) -> Image.Image:
    img = image.convert("RGB").copy()
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.load_default()
    except Exception:
        font = None

    for b in gt_boxes:
        draw.rectangle([b.x0, b.y0, b.x1, b.y1], outline=GT_COLOR, width=3)
        label = f"GT: {names.get(b.class_id, b.class_id)}"
        draw.text((b.x0 + 2, max(0, b.y0 - 12)), label, fill=GT_COLOR, font=font)

    for b in pred_boxes:
        draw.rectangle([b.x0, b.y0, b.x1, b.y1], outline=PRED_COLOR, width=2)
        label = f"{names.get(b.class_id, b.class_id)} {b.conf * 100:.0f}%"
        draw.text((b.x0 + 2, b.y1 + 2), label, fill=PRED_COLOR, font=font)

    # legend
    draw.rectangle([5, 5, 16, 16], outline=GT_COLOR, width=2)
    draw.text((20, 4), "ground truth", fill=GT_COLOR, font=font)
    draw.rectangle([5, 22, 16, 33], outline=PRED_COLOR, width=2)
    draw.text((20, 21), "prediction", fill=PRED_COLOR, font=font)
    return img


def main() -> int:
    parser = argparse.ArgumentParser(description="Visualize predictions vs ground truth on test images")
    parser.add_argument("--weights", default=str(MODELS_DIR / "best.pt"))
    parser.add_argument("--data", default=str(DEFAULT_DATA_YAML))
    parser.add_argument("--split", default="test", choices=["train", "val", "test"])
    parser.add_argument("--conf", type=float, default=0.25)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--device", default=None)
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--out-dir", default=str(RESULTS_DIR / "predictions"))
    args = parser.parse_args()

    weights = Path(args.weights)
    if not weights.exists():
        print(f"ERROR: model weights not found at {weights}. Run training/train.py first.")
        return 1

    try:
        from ultralytics import YOLO
    except ImportError:
        print("ERROR: ultralytics is not installed. Run: pip install ultralytics torch")
        return 1

    cfg = load_data_yaml(args.data)
    images_dir = {"train": cfg.train_images, "val": cfg.val_images, "test": cfg.test_images}[args.split]
    labels_dir = {"train": cfg.train_labels, "val": cfg.val_labels, "test": cfg.test_labels}[args.split]
    images = list_images(images_dir)[: args.limit]
    if not images:
        print(f"ERROR: no images found in {images_dir}.")
        return 1

    out_dir = ensure_dir(Path(args.out_dir))
    model = YOLO(str(weights))
    n_saved = 0

    for image_path in images:
        result = model.predict(source=str(image_path), conf=args.conf, imgsz=args.imgsz, device=args.device, verbose=False)[0]
        img_w, img_h = result.orig_shape[1], result.orig_shape[0]
        pred_boxes = []
        for b in result.boxes:
            x0, y0, x1, y1 = b.xyxy[0].tolist()
            pred_boxes.append(Box(int(b.cls[0]), x0, y0, x1, y1, float(b.conf[0])))

        gt_boxes = []
        label_path = labels_dir / f"{image_path.stem}.txt"
        if label_path.exists():
            for line in label_path.read_text(encoding="utf-8").splitlines():
                parsed = parse_yolo_label_line(line)
                if parsed:
                    class_id, xc, yc, w, h = parsed
                    gt_boxes.append(yolo_to_box(class_id, xc, yc, w, h, img_w, img_h))

        img = Image.open(image_path)
        annotated = draw(img, gt_boxes, pred_boxes, cfg.names)
        out_path = out_dir / f"{image_path.stem}.jpg"
        annotated.save(out_path, quality=90)
        n_saved += 1
        preds_str = ", ".join(f"{cfg.names.get(b.class_id, b.class_id)} {b.conf*100:.0f}%" for b in pred_boxes)
        print(f"{image_path.name}: {preds_str or '(no detections)'}")

    print(f"Saved {n_saved} prediction visualizations to {out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
