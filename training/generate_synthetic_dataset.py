#!/usr/bin/env python3
"""Generate a small SYNTHETIC dataset for smoke-testing the training pipeline.

This does NOT create real room photos. It draws simple colored rectangles on
a canvas to stand in for bed sheets/pillows/tables/glasses/teacups, with
correctly computed YOLO labels, purely so that check_dataset.py, train.py,
validate.py and test.py can be exercised end-to-end without a real dataset.

Any metrics produced from this data are meaningless for real-world use and
must always be presented as DEMO / SYNTHETIC, never as real model accuracy.

Usage:
    python training/generate_synthetic_dataset.py --count 40 --seed 42
"""
from __future__ import annotations

import argparse
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import load_data_yaml, DEFAULT_DATA_YAML, ensure_dir

try:
    from PIL import Image, ImageDraw
except ImportError:
    print("Pillow is required: pip install Pillow")
    raise

# Rough color per class, just for visual variety
CLASS_COLORS = {
    0: (200, 200, 230),  # bed_sheet - pale lavender
    1: (240, 200, 150),  # pillow - tan
    2: (150, 110, 70),   # table - brown
    3: (180, 220, 240),  # glass - light blue (translucent-ish)
    4: (210, 130, 90),   # teacup - terracotta
}

IMG_W, IMG_H = 640, 480


def random_box(rng: random.Random, min_w=60, max_w=220, min_h=50, max_h=180):
    w = rng.randint(min_w, max_w)
    h = rng.randint(min_h, max_h)
    x0 = rng.randint(0, IMG_W - w)
    y0 = rng.randint(0, IMG_H - h)
    return x0, y0, x0 + w, y0 + h


def to_yolo(box, img_w=IMG_W, img_h=IMG_H):
    x0, y0, x1, y1 = box
    xc = (x0 + x1) / 2 / img_w
    yc = (y0 + y1) / 2 / img_h
    w = (x1 - x0) / img_w
    h = (y1 - y0) / img_h
    return xc, yc, w, h


def make_sample(rng: random.Random, index: int, names: dict[int, str]):
    img = Image.new("RGB", (IMG_W, IMG_H), color=(245, 245, 240))
    draw = ImageDraw.Draw(img)
    labels = []

    # bed area (always present, occupies left 2/3, top-heavy)
    bed_box = (20, 40, 420, 300)
    draw.rectangle(bed_box, fill=(230, 230, 235), outline=(180, 180, 190), width=3)

    tidy = rng.random() > 0.4

    # bed sheet
    sheet_box = (30, 60, 400, 280) if tidy else (60, 90, 340, 260)
    draw.rectangle(sheet_box, fill=CLASS_COLORS[0])
    labels.append((0,) + to_yolo(sheet_box))

    # pillows: proper (on bed) or misplaced (off bed) depending on `tidy`
    n_pillows = rng.randint(1, 2)
    for _ in range(n_pillows):
        if tidy:
            box = random_box(rng, 60, 110, 40, 70)
            box = (min(box[0], 370), min(box[1], 120), min(box[0], 370) + (box[2] - box[0]), min(box[1], 120) + (box[3] - box[1]))
        else:
            box = (rng.randint(430, 600), rng.randint(340, 440), 0, 0)
            box = (box[0], box[1], box[0] + 70, box[1] + 45)
        draw.rectangle(box, fill=CLASS_COLORS[1])
        labels.append((1,) + to_yolo(box))

    # table (bottom-right area)
    table_box = (440, 300, 620, 460)
    draw.rectangle(table_box, fill=CLASS_COLORS[2])
    labels.append((2,) + to_yolo(table_box))

    # glass: proper (on table) or misplaced (on floor, away from table)
    if tidy:
        gx0, gy0 = rng.randint(450, 520), rng.randint(310, 340)
        box = (gx0, gy0, gx0 + 25, gy0 + 40)
    else:
        gx0, gy0 = rng.randint(40, 200), rng.randint(400, 450)
        box = (gx0, gy0, gx0 + 25, gy0 + 35)
    draw.ellipse(box, fill=CLASS_COLORS[3], outline=(100, 130, 140))
    labels.append((3,) + to_yolo(box))

    # teacup: proper (on table) or misplaced
    if tidy:
        tx0, ty0 = rng.randint(530, 590), rng.randint(315, 345)
        box = (tx0, ty0, tx0 + 30, ty0 + 25)
    else:
        tx0, ty0 = rng.randint(200, 380), rng.randint(410, 450)
        box = (tx0, ty0, tx0 + 30, ty0 + 25)
    draw.ellipse(box, fill=CLASS_COLORS[4], outline=(120, 70, 40))
    labels.append((4,) + to_yolo(box))

    return img, labels, tidy


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate a synthetic YOLO dataset for smoke-testing")
    parser.add_argument("--count", type=int, default=40, help="Total number of synthetic images")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--data", default=str(DEFAULT_DATA_YAML))
    parser.add_argument("--train-ratio", type=float, default=0.7)
    parser.add_argument("--val-ratio", type=float, default=0.2)
    args = parser.parse_args()

    cfg = load_data_yaml(args.data)
    rng = random.Random(args.seed)

    n_train = int(args.count * args.train_ratio)
    n_val = int(args.count * args.val_ratio)
    n_test = args.count - n_train - n_val
    splits = (["train"] * n_train) + (["val"] * n_val) + (["test"] * n_test)
    rng.shuffle(splits)

    dirs = {
        "train": (cfg.train_images, cfg.train_labels),
        "val": (cfg.val_images, cfg.val_labels),
        "test": (cfg.test_images, cfg.test_labels),
    }
    for images_dir, labels_dir in dirs.values():
        ensure_dir(images_dir)
        ensure_dir(labels_dir)

    for i, split in enumerate(splits):
        img, labels, tidy = make_sample(rng, i, cfg.names)
        images_dir, labels_dir = dirs[split]
        stem = f"synthetic_{i:04d}_{'tidy' if tidy else 'messy'}"
        img.save(images_dir / f"{stem}.jpg", quality=90)
        with open(labels_dir / f"{stem}.txt", "w", encoding="utf-8") as f:
            for class_id, xc, yc, w, h in labels:
                f.write(f"{class_id} {xc:.6f} {yc:.6f} {w:.6f} {h:.6f}\n")

    print(f"Generated {args.count} SYNTHETIC images ({n_train} train / {n_val} val / {n_test} test)")
    print("These are placeholder shapes, NOT real room photos.")
    print("Run `python training/check_dataset.py` next to validate the dataset.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
