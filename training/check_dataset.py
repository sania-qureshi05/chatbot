#!/usr/bin/env python3
"""Validate the YOLO dataset described by dataset/data.yaml.

Checks for:
  - missing images / missing labels
  - malformed label lines (wrong token count, non-numeric values)
  - invalid class IDs (outside 0..nc-1)
  - bounding boxes outside the valid [0, 1] range or with non-positive size
  - empty (0-byte) label files -> reported as background images, not errors
  - duplicate filenames across splits (same stem in train AND val, etc.)
  - directory structure sanity (images/labels split folders exist)

Usage:
    python training/check_dataset.py
    python training/check_dataset.py --data dataset/data.yaml --strict
"""
from __future__ import annotations

import argparse
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DEFAULT_DATA_YAML, list_images, load_data_yaml, parse_yolo_label_line, save_json, RESULTS_DIR


def check_split(split_name: str, images_dir: Path, labels_dir: Path, nc: int) -> dict:
    report = {
        "split": split_name,
        "images_dir": str(images_dir),
        "labels_dir": str(labels_dir),
        "num_images": 0,
        "num_labels": 0,
        "missing_labels": [],
        "missing_images_for_labels": [],
        "malformed_lines": [],
        "invalid_class_ids": [],
        "invalid_boxes": [],
        "empty_label_files": [],
        "class_counts": Counter(),
        "filenames": [],
    }

    if not images_dir.exists():
        report["error"] = f"images directory does not exist: {images_dir}"
        return report
    if not labels_dir.exists():
        report["error"] = f"labels directory does not exist: {labels_dir}"
        return report

    images = list_images(images_dir)
    report["num_images"] = len(images)
    image_stems = {p.stem for p in images}
    report["filenames"] = sorted(image_stems)

    label_files = sorted(labels_dir.glob("*.txt"))
    report["num_labels"] = len(label_files)
    label_stems = {p.stem for p in label_files}

    for stem in sorted(image_stems - label_stems):
        report["missing_labels"].append(stem)

    for stem in sorted(label_stems - image_stems):
        report["missing_images_for_labels"].append(stem)

    for label_file in label_files:
        if label_file.stem not in image_stems:
            continue
        text = label_file.read_text(encoding="utf-8").strip()
        if text == "":
            report["empty_label_files"].append(label_file.stem)
            continue
        for line_no, line in enumerate(text.splitlines(), start=1):
            if not line.strip():
                continue
            parsed = parse_yolo_label_line(line)
            if parsed is None:
                report["malformed_lines"].append(f"{label_file.name}:{line_no}: '{line.strip()}'")
                continue
            class_id, xc, yc, w, h = parsed
            if not (0 <= class_id < nc):
                report["invalid_class_ids"].append(f"{label_file.name}:{line_no}: class_id={class_id}")
                continue
            values_ok = all(0.0 <= v <= 1.0 for v in (xc, yc)) and 0.0 < w <= 1.0 and 0.0 < h <= 1.0
            if not values_ok:
                report["invalid_boxes"].append(
                    f"{label_file.name}:{line_no}: xc={xc} yc={yc} w={w} h={h}"
                )
                continue
            report["class_counts"][class_id] += 1

    return report


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate the Room Tidiness Detector dataset")
    parser.add_argument("--data", default=str(DEFAULT_DATA_YAML), help="Path to data.yaml")
    parser.add_argument("--strict", action="store_true", help="Exit with code 1 if any issue is found")
    args = parser.parse_args()

    cfg = load_data_yaml(args.data)

    splits = {
        "train": (cfg.train_images, cfg.train_labels),
        "val": (cfg.val_images, cfg.val_labels),
        "test": (cfg.test_images, cfg.test_labels),
    }

    reports = {}
    for split_name, (images_dir, labels_dir) in splits.items():
        reports[split_name] = check_split(split_name, images_dir, labels_dir, cfg.nc)

    # Duplicate filenames across splits
    stem_to_splits: dict[str, list[str]] = defaultdict(list)
    for split_name, rep in reports.items():
        for stem in rep.get("filenames", []):
            stem_to_splits[stem].append(split_name)
    duplicates = {stem: splits_ for stem, splits_ in stem_to_splits.items() if len(splits_) > 1}

    total_images = sum(r["num_images"] for r in reports.values())
    total_labels = sum(r["num_labels"] for r in reports.values())
    class_totals: Counter = Counter()
    for r in reports.values():
        class_totals.update(r["class_counts"])

    total_issues = 0
    for r in reports.values():
        total_issues += len(r.get("missing_labels", []))
        total_issues += len(r.get("missing_images_for_labels", []))
        total_issues += len(r.get("malformed_lines", []))
        total_issues += len(r.get("invalid_class_ids", []))
        total_issues += len(r.get("invalid_boxes", []))
        if "error" in r:
            total_issues += 1
    total_issues += len(duplicates)

    # ---- Print report ----
    print("=" * 60)
    print("DATASET CHECK — Room Tidiness Detector")
    print("=" * 60)
    for split_name in ("train", "val", "test"):
        r = reports[split_name]
        if "error" in r:
            print(f"{split_name.capitalize():10s} images: ERROR — {r['error']}")
        else:
            print(f"{split_name.capitalize():10s} images: {r['num_images']:5d}   labels: {r['num_labels']:5d}")
    print(f"{'Total':10s} images: {total_images:5d}")
    print()
    print("Classes:")
    for class_id in sorted(cfg.names):
        name = cfg.names[class_id]
        count = class_totals.get(class_id, 0)
        print(f"  {class_id}: {name:12s} {count:5d} annotations")
    unknown_classes = set(class_totals) - set(cfg.names)
    if unknown_classes:
        print(f"  WARNING: found annotations for class ids not in data.yaml: {sorted(unknown_classes)}")

    print()
    print("Issues:")
    for split_name in ("train", "val", "test"):
        r = reports[split_name]
        if "error" in r:
            continue
        print(f"  [{split_name}] missing labels:            {len(r['missing_labels'])}")
        print(f"  [{split_name}] labels with no image:       {len(r['missing_images_for_labels'])}")
        print(f"  [{split_name}] malformed lines:            {len(r['malformed_lines'])}")
        print(f"  [{split_name}] invalid class ids:          {len(r['invalid_class_ids'])}")
        print(f"  [{split_name}] invalid boxes:               {len(r['invalid_boxes'])}")
        print(f"  [{split_name}] empty label files (bg imgs): {len(r['empty_label_files'])}")
    print(f"  duplicate filenames across splits:  {len(duplicates)}")
    if duplicates:
        for stem, splits_ in list(duplicates.items())[:10]:
            print(f"    - {stem}: appears in {splits_}")

    status = "READY" if total_images > 0 and total_issues == 0 else (
        "NO DATA" if total_images == 0 else "ISSUES FOUND"
    )
    print()
    print(f"Dataset status: {status}")
    print("=" * 60)

    save_json(
        RESULTS_DIR / "metrics" / "dataset_check_report.json",
        {
            "total_images": total_images,
            "total_labels": total_labels,
            "class_totals": {cfg.names.get(k, str(k)): v for k, v in class_totals.items()},
            "duplicates": duplicates,
            "total_issues": total_issues,
            "status": status,
            "splits": {
                name: {k: v for k, v in r.items() if k != "filenames"} for name, r in reports.items()
            },
        },
    )
    print("Full report saved to results/metrics/dataset_check_report.json")

    if args.strict and total_issues > 0:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
