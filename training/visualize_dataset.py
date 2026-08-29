#!/usr/bin/env python3
"""Visualize sample training images with their ground-truth bounding boxes,
and plot the per-class annotation distribution.

Outputs:
    results/dataset_samples/sample_XXX.jpg   (annotated sample images)
    results/class_distribution.png           (bar chart of class counts)

Usage:
    python training/visualize_dataset.py --split train --num-samples 12
"""
from __future__ import annotations

import argparse
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DEFAULT_DATA_YAML, RESULTS_DIR, ensure_dir, list_images, load_data_yaml, parse_yolo_label_line

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from PIL import Image, ImageDraw, ImageFont

BOX_COLORS = [
    (231, 76, 60), (52, 152, 219), (46, 204, 113), (241, 196, 15), (155, 89, 182),
    (26, 188, 156), (230, 126, 34),
]


def draw_boxes(image: Image.Image, boxes: list[tuple[int, float, float, float, float]], names: dict[int, str]) -> Image.Image:
    img = image.convert("RGB").copy()
    draw = ImageDraw.Draw(img)
    w, h = img.size
    try:
        font = ImageFont.load_default()
    except Exception:
        font = None
    for class_id, xc, yc, bw, bh in boxes:
        color = BOX_COLORS[class_id % len(BOX_COLORS)]
        x0 = (xc - bw / 2) * w
        y0 = (yc - bh / 2) * h
        x1 = (xc + bw / 2) * w
        y1 = (yc + bh / 2) * h
        draw.rectangle([x0, y0, x1, y1], outline=color, width=3)
        label = names.get(class_id, str(class_id))
        draw.rectangle([x0, y0 - 14, x0 + 8 * len(label) + 6, y0], fill=color)
        draw.text((x0 + 3, y0 - 13), label, fill=(255, 255, 255), font=font)
    return img


def main() -> int:
    parser = argparse.ArgumentParser(description="Visualize dataset samples and class distribution")
    parser.add_argument("--data", default=str(DEFAULT_DATA_YAML))
    parser.add_argument("--split", default="train", choices=["train", "val", "test"])
    parser.add_argument("--num-samples", type=int, default=12)
    args = parser.parse_args()

    cfg = load_data_yaml(args.data)
    images_dir = {"train": cfg.train_images, "val": cfg.val_images, "test": cfg.test_images}[args.split]
    labels_dir = {"train": cfg.train_labels, "val": cfg.val_labels, "test": cfg.test_labels}[args.split]

    images = list_images(images_dir)
    if not images:
        print(f"No images found in {images_dir}. Add images first (see dataset/README.md).")
        return 1

    out_dir = ensure_dir(RESULTS_DIR / "dataset_samples")
    class_counts: Counter = Counter()

    # tally full-split class distribution (not just the sampled subset)
    for label_file in sorted(labels_dir.glob("*.txt")):
        for line in label_file.read_text(encoding="utf-8").splitlines():
            parsed = parse_yolo_label_line(line)
            if parsed:
                class_counts[parsed[0]] += 1

    n_saved = 0
    for image_path in images[: args.num_samples]:
        label_file = labels_dir / (image_path.stem + ".txt")
        boxes = []
        if label_file.exists():
            for line in label_file.read_text(encoding="utf-8").splitlines():
                parsed = parse_yolo_label_line(line)
                if parsed:
                    boxes.append(parsed)
        img = Image.open(image_path)
        annotated = draw_boxes(img, boxes, cfg.names)
        out_path = out_dir / f"sample_{n_saved:03d}_{image_path.stem}.jpg"
        annotated.save(out_path, quality=90)
        n_saved += 1

    print(f"Saved {n_saved} annotated samples to {out_dir}")

    # class distribution chart
    labels = [cfg.names.get(i, str(i)) for i in sorted(cfg.names)]
    values = [class_counts.get(i, 0) for i in sorted(cfg.names)]
    fig, ax = plt.subplots(figsize=(8, 5))
    bars = ax.bar(labels, values, color=["#e74c3c", "#3498db", "#2ecc71", "#f1c40f", "#9b59b6"][: len(labels)])
    ax.set_title(f"Class distribution — {args.split} split")
    ax.set_ylabel("Number of annotations")
    for bar, value in zip(bars, values):
        ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height(), str(value), ha="center", va="bottom")
    fig.tight_layout()
    chart_path = RESULTS_DIR / "class_distribution.png"
    fig.savefig(chart_path, dpi=150)
    plt.close(fig)
    print(f"Saved class distribution chart to {chart_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
