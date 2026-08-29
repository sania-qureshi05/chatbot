#!/usr/bin/env python3
"""Run Ultralytics validation of a trained model against the val split.

Usage:
    python training/validate.py --weights models/best.pt
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DEFAULT_DATA_YAML, MODELS_DIR, RESULTS_DIR, ensure_dir, load_data_yaml, save_json, write_resolved_data_yaml


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate a trained Room Tidiness Detector model")
    parser.add_argument("--weights", default=str(MODELS_DIR / "best.pt"))
    parser.add_argument("--data", default=str(DEFAULT_DATA_YAML))
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--device", default=None)
    args = parser.parse_args()

    weights = Path(args.weights)
    if not weights.exists():
        print(f"ERROR: model weights not found at {weights}.")
        print("       Run training/train.py first, or pass --weights to point at your model.")
        return 1

    try:
        from ultralytics import YOLO
    except ImportError:
        print("ERROR: ultralytics is not installed. Run: pip install ultralytics torch")
        return 1

    cfg = load_data_yaml(args.data)
    n_val = len(list(cfg.val_images.glob("*"))) if cfg.val_images.exists() else 0
    if n_val == 0:
        print("ERROR: No validation images found. Validation dataset not provided.")
        print(f"       Expected images under: {cfg.val_images}")
        return 1

    model = YOLO(str(weights))
    out_dir = ensure_dir(RESULTS_DIR / "validation")
    resolved_data_yaml = write_resolved_data_yaml(cfg)
    metrics = model.val(
        data=str(resolved_data_yaml),
        imgsz=args.imgsz,
        batch=args.batch,
        device=args.device,
        split="val",
        project=str(out_dir),
        name="run",
        exist_ok=True,
    )

    precision = float(metrics.box.mp) if hasattr(metrics.box, "mp") else None
    recall = float(metrics.box.mr) if hasattr(metrics.box, "mr") else None
    map50 = float(metrics.box.map50) if hasattr(metrics.box, "map50") else None
    map50_95 = float(metrics.box.map) if hasattr(metrics.box, "map") else None
    f1 = (
        2 * precision * recall / (precision + recall)
        if precision and recall and (precision + recall) > 0
        else None
    )

    per_class = {}
    try:
        class_names = metrics.names
        for i, name in class_names.items():
            per_class[name] = {
                "precision": float(metrics.box.p[i]) if i < len(metrics.box.p) else None,
                "recall": float(metrics.box.r[i]) if i < len(metrics.box.r) else None,
                "map50": float(metrics.box.ap50[i]) if i < len(metrics.box.ap50) else None,
            }
    except Exception:
        pass

    print("=" * 50)
    print("VALIDATION RESULTS")
    print("=" * 50)
    print(f"Precision:  {precision * 100:.1f}%" if precision is not None else "Precision:  n/a")
    print(f"Recall:     {recall * 100:.1f}%" if recall is not None else "Recall:     n/a")
    print(f"F1 Score:   {f1 * 100:.1f}%" if f1 is not None else "F1 Score:   n/a")
    print(f"mAP@50:     {map50 * 100:.1f}%" if map50 is not None else "mAP@50:     n/a")
    print(f"mAP@50-95:  {map50_95 * 100:.1f}%" if map50_95 is not None else "mAP@50-95:  n/a")
    print("=" * 50)

    result = {
        "weights": str(weights),
        "num_val_images": n_val,
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "map50": map50,
        "map50_95": map50_95,
        "per_class": per_class,
    }
    save_json(out_dir / "validation_results.json", result)
    print(f"Saved to {out_dir / 'validation_results.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
