#!/usr/bin/env python3
"""Train a YOLO object detector on the Room Tidiness Detector dataset.

Wraps Ultralytics YOLO training with project conventions: reads
dataset/data.yaml, writes results to results/training/<run>/, and copies
the resulting best.pt / last.pt into models/ so the backend can pick them
up for real inference.

Usage:
    python training/train.py --model yolov8n.pt --epochs 50 --imgsz 640 --batch 16
    python training/train.py --data dataset/data.yaml --device cpu --epochs 5   # quick smoke test

Requires: pip install ultralytics torch  (see requirements-training.txt)
"""
from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DEFAULT_DATA_YAML, MODELS_DIR, RESULTS_DIR, ensure_dir, load_data_yaml, save_json, write_resolved_data_yaml


def main() -> int:
    parser = argparse.ArgumentParser(description="Train the Room Tidiness Detector YOLO model")
    parser.add_argument("--model", default="yolov8n.pt", help="Base/pretrained YOLO model to start from")
    parser.add_argument("--data", default=str(DEFAULT_DATA_YAML))
    parser.add_argument("--epochs", type=int, default=50)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--device", default=None, help="cpu, 0, 0,1, or None for auto")
    parser.add_argument("--name", default="room_tidiness", help="Run name under results/training/")
    parser.add_argument("--patience", type=int, default=20, help="Early stopping patience")
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args()

    try:
        from ultralytics import YOLO
    except ImportError:
        print("ERROR: ultralytics is not installed. Run: pip install ultralytics torch")
        return 1

    cfg = load_data_yaml(args.data)
    n_train = len(list(cfg.train_images.glob("*"))) if cfg.train_images.exists() else 0
    n_val = len(list(cfg.val_images.glob("*"))) if cfg.val_images.exists() else 0
    if n_train == 0:
        print("ERROR: No training images found. Training dataset not provided.")
        print(f"       Expected images under: {cfg.train_images}")
        print("       See dataset/README.md for how to add your dataset, or run")
        print("       training/generate_synthetic_dataset.py for a smoke test.")
        return 1
    if n_val == 0:
        print("WARNING: No validation images found — training will proceed but validation metrics will be empty.")

    project_dir = ensure_dir(RESULTS_DIR / "training")

    print(f"Loading base model: {args.model}")
    model = YOLO(args.model)

    resolved_data_yaml = write_resolved_data_yaml(cfg)
    print(f"Starting training: epochs={args.epochs} imgsz={args.imgsz} batch={args.batch} device={args.device}")
    results = model.train(
        data=str(resolved_data_yaml),
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        device=args.device,
        project=str(project_dir),
        name=args.name,
        patience=args.patience,
        workers=args.workers,
        resume=args.resume,
        exist_ok=True,
    )

    run_dir = Path(results.save_dir)
    weights_dir = run_dir / "weights"
    best_pt = weights_dir / "best.pt"
    last_pt = weights_dir / "last.pt"

    ensure_dir(MODELS_DIR)
    if best_pt.exists():
        shutil.copy2(best_pt, MODELS_DIR / "best.pt")
        print(f"Copied best model to {MODELS_DIR / 'best.pt'}")
    if last_pt.exists():
        shutil.copy2(last_pt, MODELS_DIR / "last.pt")
        print(f"Copied last model to {MODELS_DIR / 'last.pt'}")

    # Persist a training-run summary the backend/frontend can read without
    # needing to parse Ultralytics' internal CSV/YAML formats.
    metrics = {}
    try:
        metrics_obj = results.results_dict
        metrics = {k: float(v) for k, v in metrics_obj.items()}
    except Exception:
        pass

    summary = {
        "run_name": args.name,
        "run_dir": str(run_dir),
        "base_model": args.model,
        "epochs": args.epochs,
        "imgsz": args.imgsz,
        "batch": args.batch,
        "device": args.device,
        "num_train_images": n_train,
        "num_val_images": n_val,
        "num_classes": cfg.nc,
        "class_names": cfg.names,
        "final_metrics": metrics,
        "best_weights": str(MODELS_DIR / "best.pt") if best_pt.exists() else None,
        "last_weights": str(MODELS_DIR / "last.pt") if last_pt.exists() else None,
    }
    save_json(MODELS_DIR / "training_summary.json", summary)
    save_json(run_dir / "run_summary.json", summary)
    print(f"Training summary saved to {MODELS_DIR / 'training_summary.json'}")
    print(f"Full Ultralytics artifacts (loss/PR/mAP curves, confusion matrix) in: {run_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
