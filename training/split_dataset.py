#!/usr/bin/env python3
"""Randomly split a flat folder of (image, label) pairs into train/val/test.

Use this if your annotation tool exported everything into one folder instead
of the images/train, images/val, images/test structure this project expects.

Usage:
    python training/split_dataset.py --source /path/to/flat_images_and_labels \
        --train 0.7 --val 0.2 --test 0.1
"""
from __future__ import annotations

import argparse
import random
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DEFAULT_DATA_YAML, IMAGE_EXTS, ensure_dir, load_data_yaml


def main() -> int:
    parser = argparse.ArgumentParser(description="Split a flat dataset folder into train/val/test")
    parser.add_argument("--source", required=True, help="Folder containing images + matching .txt labels, flat")
    parser.add_argument("--data", default=str(DEFAULT_DATA_YAML))
    parser.add_argument("--train", type=float, default=0.7)
    parser.add_argument("--val", type=float, default=0.2)
    parser.add_argument("--test", type=float, default=0.1)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--copy", action="store_true", help="Copy files instead of moving them")
    args = parser.parse_args()

    total_ratio = args.train + args.val + args.test
    if abs(total_ratio - 1.0) > 1e-6:
        print(f"ERROR: --train + --val + --test must sum to 1.0 (got {total_ratio})")
        return 1

    source = Path(args.source)
    images = sorted(p for p in source.iterdir() if p.suffix.lower() in IMAGE_EXTS)
    if not images:
        print(f"No images found in {source}")
        return 1

    rng = random.Random(args.seed)
    rng.shuffle(images)

    n_train = int(len(images) * args.train)
    n_val = int(len(images) * args.val)
    split_map = (
        [("train", p) for p in images[:n_train]]
        + [("val", p) for p in images[n_train:n_train + n_val]]
        + [("test", p) for p in images[n_train + n_val:]]
    )

    cfg = load_data_yaml(args.data)
    dest_images = {"train": cfg.train_images, "val": cfg.val_images, "test": cfg.test_images}
    dest_labels = {"train": cfg.train_labels, "val": cfg.val_labels, "test": cfg.test_labels}
    for d in list(dest_images.values()) + list(dest_labels.values()):
        ensure_dir(d)

    op = shutil.copy2 if args.copy else shutil.move
    counts = {"train": 0, "val": 0, "test": 0}
    skipped_no_label = []
    for split, image_path in split_map:
        label_path = source / (image_path.stem + ".txt")
        op(str(image_path), str(dest_images[split] / image_path.name))
        if label_path.exists():
            op(str(label_path), str(dest_labels[split] / label_path.name))
        else:
            skipped_no_label.append(image_path.name)
        counts[split] += 1

    print(f"Split {len(images)} images -> train={counts['train']} val={counts['val']} test={counts['test']}")
    if skipped_no_label:
        print(f"WARNING: {len(skipped_no_label)} images had no matching .txt label (moved anyway, no label created):")
        for name in skipped_no_label[:10]:
            print(f"  - {name}")
    print("Run `python training/check_dataset.py` next.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
