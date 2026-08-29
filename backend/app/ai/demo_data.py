"""Predefined DEMO DATA used only when DEMO_MODE=true.

These are hand-authored, clearly-labeled placeholder results so the
frontend can be demonstrated without a trained model. They are NEVER
returned when DEMO_MODE=false, and every response built from this module
carries `is_demo: True` so the frontend can (and does) render a visible
"DEMO DATA" badge instead of presenting it as a real prediction.
"""
from __future__ import annotations

import random

# A handful of realistic-looking canned outcomes so repeated demo analyses
# don't all look identical. Confidence values, boxes and reasons are
# illustrative only — they are not the output of any model.
_DEMO_SCENARIOS = [
    {
        "status": "TIDY",
        "overall_score": 92.5,
        "confidence": 0.93,
        "objects": [
            {"label": "bed_sheet", "class_id": 0, "status": "proper", "confidence": 0.95, "reason": "Bed sheet detected, appears to cover the bed properly."},
            {"label": "pillow", "class_id": 1, "status": "proper", "confidence": 0.93, "reason": "Pillow is overlapping the bed sheet — proper placement."},
            {"label": "table", "class_id": 2, "status": "proper", "confidence": 0.96, "reason": "Table detected and clearly visible."},
            {"label": "glass", "class_id": 3, "status": "proper", "confidence": 0.90, "reason": "Glass is overlapping the table — proper placement."},
            {"label": "teacup", "class_id": 4, "status": "proper", "confidence": 0.91, "reason": "Teacup is overlapping the table — proper placement."},
        ],
        "issues": [],
        "recommendations": ["Room looks great — keep it up!"],
    },
    {
        "status": "MOSTLY_TIDY",
        "overall_score": 71.0,
        "confidence": 0.85,
        "objects": [
            {"label": "bed_sheet", "class_id": 0, "status": "proper", "confidence": 0.90, "reason": "Bed sheet detected, appears to cover the bed properly."},
            {"label": "pillow", "class_id": 1, "status": "proper", "confidence": 0.88, "reason": "Pillow is overlapping the bed sheet — proper placement."},
            {"label": "table", "class_id": 2, "status": "proper", "confidence": 0.92, "reason": "Table detected and clearly visible."},
            {"label": "glass", "class_id": 3, "status": "misplaced", "confidence": 0.81, "reason": "Glass is below the table and too far away — likely misplaced."},
            {"label": "teacup", "class_id": 4, "status": "proper", "confidence": 0.86, "reason": "Teacup is overlapping the table — proper placement."},
        ],
        "issues": ["Glass appears misplaced."],
        "recommendations": ["Move the glass back to its proper place."],
    },
    {
        "status": "UNORGANIZED",
        "overall_score": 41.5,
        "confidence": 0.78,
        "objects": [
            {"label": "bed_sheet", "class_id": -1, "status": "needs_attention", "confidence": 0.0, "reason": "No bed sheet detected — the bed may be uncovered or messy."},
            {"label": "pillow", "class_id": 1, "status": "misplaced", "confidence": 0.72, "reason": "Pillow is left of the bed sheet and too far away — likely misplaced."},
            {"label": "table", "class_id": 2, "status": "proper", "confidence": 0.88, "reason": "Table detected and clearly visible."},
            {"label": "glass", "class_id": 3, "status": "misplaced", "confidence": 0.69, "reason": "Glass is below the table and too far away — likely misplaced."},
            {"label": "teacup", "class_id": -1, "status": "not_detected", "confidence": 0.0, "reason": "No teacup detected in the image."},
        ],
        "issues": [
            "Bed sheet needs attention: No bed sheet detected — the bed may be uncovered or messy.",
            "Pillow appears misplaced.",
            "Glass appears misplaced.",
        ],
        "recommendations": [
            "Check the bed sheet — the bed may be uncovered or messy.",
            "Move the pillow back to its proper place.",
            "Move the glass back to its proper place.",
        ],
    },
]


def get_demo_analysis(seed: int | None = None) -> dict:
    """Return one of the canned DEMO scenarios, deterministically if `seed`
    is given (so tests are reproducible), otherwise randomly chosen."""
    rng = random.Random(seed)
    scenario = rng.choice(_DEMO_SCENARIOS)
    # Deep-copy-ish: return a fresh dict so callers can safely mutate it.
    return {
        "status": scenario["status"],
        "overall_score": scenario["overall_score"],
        "confidence": scenario["confidence"],
        "objects": [dict(o, box=None) for o in scenario["objects"]],
        "issues": list(scenario["issues"]),
        "recommendations": list(scenario["recommendations"]),
    }


DEMO_MODEL_METRICS = {
    "model_available": False,
    "is_demo_data": True,
    "precision": 0.914,
    "recall": 0.898,
    "f1": 0.906,
    "map50": 0.921,
    "map50_95": 0.764,
    "model_performance_score": 0.921,
    "per_class": {
        "bed_sheet": {"precision": 0.91, "recall": 0.88, "map50": 0.90},
        "pillow": {"precision": 0.94, "recall": 0.92, "map50": 0.93},
        "table": {"precision": 0.96, "recall": 0.94, "map50": 0.95},
        "glass": {"precision": 0.87, "recall": 0.84, "map50": 0.85},
        "teacup": {"precision": 0.90, "recall": 0.88, "map50": 0.89},
    },
    "message": "DEMO DATA — these are illustrative example numbers, not a real evaluation. "
               "Run the training pipeline (training/README.md) and disable DEMO_MODE to see real metrics.",
}
