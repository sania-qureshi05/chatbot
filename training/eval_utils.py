"""IoU-based matching between ground-truth and predicted boxes.

Shared by test.py, create_confusion_matrix.py and visualize_predictions.py so
the exact same matching logic backs the confusion matrix, the per-class
metrics table and the visualized predictions.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Box:
    class_id: int
    x0: float
    y0: float
    x1: float
    y1: float
    conf: float = 1.0


def iou(a: Box, b: Box) -> float:
    ix0, iy0 = max(a.x0, b.x0), max(a.y0, b.y0)
    ix1, iy1 = min(a.x1, b.x1), min(a.y1, b.y1)
    iw, ih = max(0.0, ix1 - ix0), max(0.0, iy1 - iy0)
    inter = iw * ih
    if inter <= 0:
        return 0.0
    area_a = max(0.0, a.x1 - a.x0) * max(0.0, a.y1 - a.y0)
    area_b = max(0.0, b.x1 - b.x0) * max(0.0, b.y1 - b.y0)
    union = area_a + area_b - inter
    return inter / union if union > 0 else 0.0


def yolo_to_box(class_id: int, xc: float, yc: float, w: float, h: float, img_w: int, img_h: int, conf: float = 1.0) -> Box:
    x0 = (xc - w / 2) * img_w
    y0 = (yc - h / 2) * img_h
    x1 = (xc + w / 2) * img_w
    y1 = (yc + h / 2) * img_h
    return Box(class_id, x0, y0, x1, y1, conf)


@dataclass
class MatchResult:
    true_positives: list[tuple[Box, Box]] = field(default_factory=list)   # (gt, pred) same class, IoU >= thr
    false_positives: list[Box] = field(default_factory=list)               # predicted, no matching gt
    false_negatives: list[Box] = field(default_factory=list)               # gt, no matching pred
    misclassified: list[tuple[Box, Box]] = field(default_factory=list)     # IoU >= thr but wrong class


def match_boxes(gt_boxes: list[Box], pred_boxes: list[Box], iou_threshold: float = 0.5) -> MatchResult:
    """Greedy matching: highest-confidence predictions matched first."""
    result = MatchResult()
    preds_sorted = sorted(pred_boxes, key=lambda b: -b.conf)
    gt_used = [False] * len(gt_boxes)

    for pred in preds_sorted:
        best_iou = 0.0
        best_idx = -1
        for i, gt in enumerate(gt_boxes):
            if gt_used[i]:
                continue
            cur_iou = iou(pred, gt)
            if cur_iou > best_iou:
                best_iou = cur_iou
                best_idx = i

        if best_idx == -1 or best_iou < iou_threshold:
            result.false_positives.append(pred)
            continue

        gt = gt_boxes[best_idx]
        gt_used[best_idx] = True
        if gt.class_id == pred.class_id:
            result.true_positives.append((gt, pred))
        else:
            result.misclassified.append((gt, pred))

    for i, gt in enumerate(gt_boxes):
        if not gt_used[i]:
            result.false_negatives.append(gt)

    return result


def precision_recall_f1(tp: int, fp: int, fn: int) -> tuple[float, float, float]:
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) > 0 else 0.0
    return precision, recall, f1
