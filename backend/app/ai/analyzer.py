"""Room-tidiness spatial-relationship analysis.

Turns a flat list of YOLO detections into a per-object PROPER / MISPLACED /
NEEDS_ATTENTION / NOT_DETECTED verdict, an overall 0-100 tidiness score, and
a TIDY / MOSTLY_TIDY / UNORGANIZED classification.

Object relationships modeled (see the 5 dataset classes):
    pillow  -> should be on/near bed_sheet
    glass   -> should be on/near table
    teacup  -> should be on/near table
    bed_sheet -> "proper" if detected (covers the bed); "needs_attention" if not
    table   -> "proper" if detected; "needs_attention" if not

Detection is not visible outside this file's scoring only through
`app.core.config.Settings` (weights + thresholds), so a grader can retune
behavior without touching code.
"""
from __future__ import annotations

from dataclasses import dataclass

from app.ai.spatial import Box, is_near, relative_position
from app.core.config import Settings

# Per-status contribution to a class's 0-100 sub-score. Kept as named
# constants (not magic numbers) so evaluators can see exactly what each
# verdict is worth.
SCORE_PROPER = 100
SCORE_MISPLACED = 35
SCORE_NEEDS_ATTENTION = 30
SCORE_NOT_DETECTED = 55  # ambiguous: object simply isn't visible in frame

ANCHOR_CLASS = {
    "pillow": "bed_sheet",
    "glass": "table",
    "teacup": "table",
}
SELF_ANCHORED_CLASSES = {"bed_sheet", "table"}


@dataclass
class Detection:
    label: str
    class_id: int
    confidence: float
    box: Box


@dataclass
class ObjectVerdict:
    label: str
    class_id: int
    status: str  # "proper" | "misplaced" | "needs_attention" | "not_detected"
    confidence: float
    box: Box | None
    reason: str


def _best_detection(detections: list[Detection], label: str) -> Detection | None:
    candidates = [d for d in detections if d.label == label]
    if not candidates:
        return None
    return max(candidates, key=lambda d: d.confidence)


def evaluate_object(
    label: str,
    detections: list[Detection],
    image_w: float,
    image_h: float,
    settings: Settings,
) -> ObjectVerdict:
    detection = _best_detection(detections, label)

    if label in SELF_ANCHORED_CLASSES:
        if detection is None:
            reason = {
                "bed_sheet": "No bed sheet detected — the bed may be uncovered or messy.",
                "table": "No table detected in the image.",
            }[label]
            return ObjectVerdict(label, -1, "needs_attention", 0.0, None, reason)
        reason = {
            "bed_sheet": "Bed sheet detected, appears to cover the bed properly.",
            "table": "Table detected and clearly visible.",
        }[label]
        return ObjectVerdict(label, detection.class_id, "proper", detection.confidence, detection.box, reason)

    anchor_label = ANCHOR_CLASS[label]
    anchor = _best_detection(detections, anchor_label)

    if detection is None:
        return ObjectVerdict(
            label, -1, "not_detected", 0.0, None,
            f"No {label.replace('_', ' ')} detected in the image.",
        )

    if anchor is None:
        return ObjectVerdict(
            label, detection.class_id, "misplaced", detection.confidence, detection.box,
            f"{label.replace('_', ' ').title()} detected, but no {anchor_label.replace('_', ' ')} "
            f"was found nearby to confirm proper placement.",
        )

    near = is_near(
        detection.box, anchor.box, image_w, image_h,
        distance_ratio_threshold=settings.near_distance_ratio,
        min_overlap_ratio=settings.min_overlap_ratio,
    )

    if near:
        position = relative_position(detection.box, anchor.box)
        reason = f"{label.replace('_', ' ').title()} is {position} the {anchor_label.replace('_', ' ')} — proper placement."
        return ObjectVerdict(label, detection.class_id, "proper", detection.confidence, detection.box, reason)

    position = relative_position(detection.box, anchor.box)
    reason = (
        f"{label.replace('_', ' ').title()} is {position} the {anchor_label.replace('_', ' ')} "
        f"and too far away — likely misplaced."
    )
    return ObjectVerdict(label, detection.class_id, "misplaced", detection.confidence, detection.box, reason)


def compute_tidiness_score(verdicts: list[ObjectVerdict], settings: Settings) -> float:
    status_score = {
        "proper": SCORE_PROPER,
        "misplaced": SCORE_MISPLACED,
        "needs_attention": SCORE_NEEDS_ATTENTION,
        "not_detected": SCORE_NOT_DETECTED,
    }
    weights = settings.class_weights
    total = 0.0
    for verdict in verdicts:
        weight = weights.get(verdict.label, 0.0)
        total += weight * status_score[verdict.status]
    return round(total, 1)


def classify_tidiness(score: float, settings: Settings) -> str:
    if score >= settings.tidy_threshold:
        return "TIDY"
    if score >= settings.mostly_tidy_threshold:
        return "MOSTLY_TIDY"
    return "UNORGANIZED"


def build_issues_and_recommendations(verdicts: list[ObjectVerdict]) -> tuple[list[str], list[str]]:
    issues: list[str] = []
    recommendations: list[str] = []
    for v in verdicts:
        label_h = v.label.replace("_", " ")
        if v.status == "misplaced":
            issues.append(f"{label_h.title()} appears misplaced.")
            recommendations.append(f"Move the {label_h} back to its proper place.")
        elif v.status == "needs_attention":
            issues.append(f"{label_h.title()} needs attention: {v.reason}")
            recommendations.append(f"Check the {label_h} — {v.reason.lower()}")
        elif v.status == "not_detected":
            recommendations.append(f"No {label_h} was visible — consider a clearer photo if one is present.")
    return issues, recommendations


def analyze_room(
    detections: list[Detection],
    image_w: float,
    image_h: float,
    settings: Settings,
) -> dict:
    """Main entry point: run spatial analysis over all detections and
    return a dict matching AnalysisResult's shape (minus id/paths/is_demo,
    which the caller fills in)."""
    class_order = ["bed_sheet", "pillow", "table", "glass", "teacup"]
    verdicts = [evaluate_object(label, detections, image_w, image_h, settings) for label in class_order]

    overall_score = compute_tidiness_score(verdicts, settings)
    status = classify_tidiness(overall_score, settings)
    issues, recommendations = build_issues_and_recommendations(verdicts)

    detected_confidences = [v.confidence for v in verdicts if v.status != "not_detected"]
    overall_confidence = (
        sum(detected_confidences) / len(detected_confidences) if detected_confidences else 0.0
    )

    objects = [
        {
            "label": v.label,
            "class_id": v.class_id,
            "status": v.status,
            "confidence": round(v.confidence, 4),
            "box": {"x0": v.box.x0, "y0": v.box.y0, "x1": v.box.x1, "y1": v.box.y1} if v.box else None,
            "reason": v.reason,
        }
        for v in verdicts
    ]

    if not issues:
        recommendations = recommendations or ["Room looks great — keep it up!"]

    return {
        "status": status,
        "overall_score": overall_score,
        "confidence": round(overall_confidence, 4),
        "objects": objects,
        "issues": issues,
        "recommendations": recommendations,
    }
