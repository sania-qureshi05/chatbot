#!/usr/bin/env python3
"""Aggregate dataset stats, training summary, validation results and test
report into a single results/metrics/model_evaluation.json that the backend
API serves as-is for the Model Performance dashboard.

This script does NOT invent numbers: any field it cannot find on disk is
left null and the frontend must show "No trained model available" instead
of fabricating a value.

Usage:
    python training/evaluate.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DEFAULT_DATA_YAML, MODELS_DIR, RESULTS_DIR, load_data_yaml, save_json, list_images


def read_json(path: Path) -> dict | None:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return None


def main() -> int:
    cfg = load_data_yaml(DEFAULT_DATA_YAML)

    dataset_stats = {
        "num_train_images": len(list_images(cfg.train_images)),
        "num_val_images": len(list_images(cfg.val_images)),
        "num_test_images": len(list_images(cfg.test_images)),
        "num_classes": cfg.nc,
        "class_names": cfg.names,
    }

    training_summary = read_json(MODELS_DIR / "training_summary.json")
    validation_results = read_json(RESULTS_DIR / "validation" / "validation_results.json")
    test_report = read_json(RESULTS_DIR / "testing" / "test_report.json")

    best_weights_exists = (MODELS_DIR / "best.pt").exists()

    # Primary metric used for the presentation-friendly "Model Performance
    # Score" card — test mAP@50 if available, else val mAP@50, else null.
    primary_metric_source = None
    primary_metric_value = None
    if test_report and test_report.get("map50") is not None:
        primary_metric_source = "test.map50"
        primary_metric_value = test_report["map50"]
    elif validation_results and validation_results.get("map50") is not None:
        primary_metric_source = "validation.map50"
        primary_metric_value = validation_results["map50"]

    evaluation = {
        "model_available": best_weights_exists,
        "dataset": dataset_stats,
        "training": training_summary,
        "validation": validation_results,
        "test": test_report,
        "model_performance_score": {
            "value": primary_metric_value,
            "source_metric": primary_metric_source,
            "note": "Presentation-friendly score = mAP@50 from the held-out test set when available "
                    "(falls back to validation mAP@50). The underlying Precision/Recall/F1/mAP@50/"
                    "mAP@50-95 numbers are the real, reportable metrics.",
        },
    }

    out_path = RESULTS_DIR / "metrics" / "model_evaluation.json"
    save_json(out_path, evaluation)

    print("=" * 60)
    print("MODEL EVALUATION SUMMARY")
    print("=" * 60)
    print(f"Model available:  {best_weights_exists}")
    print(f"Train images:     {dataset_stats['num_train_images']}")
    print(f"Val images:       {dataset_stats['num_val_images']}")
    print(f"Test images:      {dataset_stats['num_test_images']}")
    if test_report:
        print(f"Test Precision:   {test_report['precision'] * 100:.1f}%")
        print(f"Test Recall:      {test_report['recall'] * 100:.1f}%")
        print(f"Test F1:          {test_report['f1'] * 100:.1f}%")
        if test_report.get("map50") is not None:
            print(f"Test mAP@50:      {test_report['map50'] * 100:.1f}%")
            print(f"Test mAP@50-95:   {test_report['map50_95'] * 100:.1f}%")
    else:
        print("Test report:      not found — run training/test.py")
    print("=" * 60)
    print(f"Saved aggregated evaluation to {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
