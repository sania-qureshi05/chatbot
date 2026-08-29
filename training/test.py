#!/usr/bin/env python3
"""Run the trained model against the held-out TEST split (never used in
training or validation), compute precision/recall/F1/mAP, per-class
breakdown, a confusion matrix, and save annotated prediction images.

This is the mandatory, final evaluation step before any accuracy number can
be shown as "real" in the frontend.

Usage:
    python training/test.py --weights models/best.pt
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DEFAULT_DATA_YAML, MODELS_DIR, RESULTS_DIR, ensure_dir, list_images, load_data_yaml, save_json, write_resolved_data_yaml
from eval_utils import match_boxes, precision_recall_f1
from create_confusion_matrix import generate_confusion_matrix, run_predictions, load_gt


def main() -> int:
    parser = argparse.ArgumentParser(description="Test the trained model on the held-out test split")
    parser.add_argument("--weights", default=str(MODELS_DIR / "best.pt"))
    parser.add_argument("--data", default=str(DEFAULT_DATA_YAML))
    parser.add_argument("--conf", type=float, default=0.25)
    parser.add_argument("--iou-threshold", type=float, default=0.5)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--device", default=None)
    parser.add_argument("--skip-visualizations", action="store_true")
    args = parser.parse_args()

    weights = Path(args.weights)
    if not weights.exists():
        print(f"ERROR: model weights not found at {weights}.")
        print("       Run training/train.py first. No test can be run without a trained model.")
        return 1

    try:
        from ultralytics import YOLO
    except ImportError:
        print("ERROR: ultralytics is not installed. Run: pip install ultralytics torch")
        return 1

    cfg = load_data_yaml(args.data)
    images = list_images(cfg.test_images)
    if not images:
        print("ERROR: No test images found. Test dataset not provided.")
        print(f"       Expected images under: {cfg.test_images}")
        print("       Testing must use images the model has never seen during training/validation.")
        return 1

    print(f"Running inference on {len(images)} test images (held-out split, never used for training)...")
    predictions = run_predictions(weights, images, args.conf, args.imgsz, args.device)

    # ---- IoU-matched precision/recall/F1, overall + per class (fixed conf threshold) ----
    names = cfg.names
    class_ids = sorted(names)
    tp_count = {c: 0 for c in class_ids}
    fp_count = {c: 0 for c in class_ids}
    fn_count = {c: 0 for c in class_ids}

    for image_path in images:
        preds, img_w, img_h = predictions[image_path.stem]
        gt_boxes = load_gt(cfg.test_labels / f"{image_path.stem}.txt", img_w, img_h)
        result = match_boxes(gt_boxes, preds, args.iou_threshold)

        for gt, _pred in result.true_positives:
            tp_count[gt.class_id] += 1
        for gt, pred in result.misclassified:
            fn_count[gt.class_id] += 1
            fp_count[pred.class_id] += 1
        for pred in result.false_positives:
            fp_count[pred.class_id] += 1
        for gt in result.false_negatives:
            fn_count[gt.class_id] += 1

    per_class = {}
    total_tp = total_fp = total_fn = 0
    for c in class_ids:
        p, r, f1 = precision_recall_f1(tp_count[c], fp_count[c], fn_count[c])
        per_class[names[c]] = {
            "precision": round(p, 4),
            "recall": round(r, 4),
            "f1": round(f1, 4),
            "tp": tp_count[c],
            "fp": fp_count[c],
            "fn": fn_count[c],
        }
        total_tp += tp_count[c]
        total_fp += fp_count[c]
        total_fn += fn_count[c]

    overall_p, overall_r, overall_f1 = precision_recall_f1(total_tp, total_fp, total_fn)

    # ---- Official Ultralytics mAP (sweeps confidence internally) ----
    map50 = map50_95 = None
    try:
        model = YOLO(str(weights))
        resolved_data_yaml = write_resolved_data_yaml(cfg)
        val_metrics = model.val(
            data=str(resolved_data_yaml),
            split="test",
            imgsz=args.imgsz,
            device=args.device,
            project=str(RESULTS_DIR / "testing"),
            name="ultralytics_val",
            exist_ok=True,
        )
        map50 = float(val_metrics.box.map50)
        map50_95 = float(val_metrics.box.map)
    except Exception as exc:  # pragma: no cover
        print(f"WARNING: could not compute mAP via ultralytics val(): {exc}")

    # ---- Confusion matrix (reuses the predictions we already computed) ----
    out_dir = ensure_dir(RESULTS_DIR / "testing")
    cm_payload = generate_confusion_matrix(
        weights, args.data, "test", args.conf, args.iou_threshold, args.imgsz, args.device,
        out_dir / "confusion_matrix.png", predictions=predictions,
    )

    # ---- Prediction visualizations ----
    if not args.skip_visualizations:
        from visualize_predictions import draw
        from PIL import Image
        pred_dir = ensure_dir(RESULTS_DIR / "predictions")
        for image_path in images:
            preds, img_w, img_h = predictions[image_path.stem]
            gt_boxes = load_gt(cfg.test_labels / f"{image_path.stem}.txt", img_w, img_h)
            img = Image.open(image_path)
            annotated = draw(img, gt_boxes, preds, names)
            annotated.save(pred_dir / f"{image_path.stem}.jpg", quality=90)
        print(f"Saved {len(images)} annotated prediction images to {pred_dir}")

    # ---- Report ----
    print("=" * 60)
    print("TEST REPORT — held-out test split")
    print("=" * 60)
    print(f"Test images:          {len(images)}")
    print(f"Precision (IoU-matched, conf>={args.conf}): {overall_p * 100:.1f}%")
    print(f"Recall    (IoU-matched, conf>={args.conf}): {overall_r * 100:.1f}%")
    print(f"F1 Score:                                    {overall_f1 * 100:.1f}%")
    if map50 is not None:
        print(f"mAP@50:                                      {map50 * 100:.1f}%")
        print(f"mAP@50-95:                                    {map50_95 * 100:.1f}%")
    print()
    print(f"{'Class':<12}{'Precision':>10}{'Recall':>10}{'mAP@50':>10}")
    for c in class_ids:
        name = names[c]
        p = per_class[name]["precision"] * 100
        r = per_class[name]["recall"] * 100
        print(f"{name:<12}{p:>9.1f}%{r:>9.1f}%{'n/a':>10}")
    print("=" * 60)

    report = {
        "weights": str(weights),
        "num_test_images": len(images),
        "conf_threshold": args.conf,
        "iou_threshold": args.iou_threshold,
        "precision": round(overall_p, 4),
        "recall": round(overall_r, 4),
        "f1": round(overall_f1, 4),
        "map50": map50,
        "map50_95": map50_95,
        "per_class": per_class,
        "confusion_matrix": cm_payload,
        "is_demo_data": False,
    }
    save_json(out_dir / "test_report.json", report)
    print(f"Full report saved to {out_dir / 'test_report.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
