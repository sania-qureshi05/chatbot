"""Reads model status/metrics from disk (produced by training/evaluate.py),
falling back to clearly-labeled DEMO DATA when DEMO_MODE is on or no
evaluation has been run yet."""
from __future__ import annotations

import json
from pathlib import Path

from app.ai import demo_data
from app.ai.detector import is_model_available
from app.core.config import Settings
from app.services.dataset_service import get_dataset_status


def _read_json(path: Path) -> dict | None:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return None


def get_model_status(settings: Settings) -> dict:
    dataset = get_dataset_status(settings)
    return {
        "demo_mode": settings.demo_mode,
        "model_available": is_model_available(settings),
        "weights_path": str(settings.model_weights) if is_model_available(settings) else None,
        "dataset_status": dataset["status"],
        "num_train_images": dataset["num_train_images"],
        "num_val_images": dataset["num_val_images"],
        "num_test_images": dataset["num_test_images"],
        "num_classes": dataset["num_classes"],
        "class_names": get_class_names(settings),
    }


def get_class_names(settings: Settings) -> dict[int, str]:
    try:
        import sys

        training_dir = settings.repo_root / "training"
        if str(training_dir) not in sys.path:
            sys.path.insert(0, str(training_dir))
        from common import load_data_yaml  # type: ignore

        if settings.data_yaml.exists():
            return load_data_yaml(settings.data_yaml).names
    except Exception:
        pass
    return {0: "bed_sheet", 1: "pillow", 2: "table", 3: "glass", 4: "teacup"}


def get_model_metrics(settings: Settings) -> dict:
    if settings.demo_mode:
        return dict(demo_data.DEMO_MODEL_METRICS)

    evaluation_path = settings.results_dir / "metrics" / "model_evaluation.json"
    evaluation = _read_json(evaluation_path)

    if not evaluation or not evaluation.get("model_available"):
        return {
            "model_available": False,
            "is_demo_data": False,
            "message": "No trained model available. Run training first (see training/README.md), "
                       "then `python training/evaluate.py`.",
            "per_class": {},
        }

    test = evaluation.get("test") or {}
    validation = evaluation.get("validation") or {}
    score = evaluation.get("model_performance_score", {})

    return {
        "model_available": True,
        "is_demo_data": False,
        "precision": test.get("precision", validation.get("precision")),
        "recall": test.get("recall", validation.get("recall")),
        "f1": test.get("f1", validation.get("f1")),
        "map50": test.get("map50", validation.get("map50")),
        "map50_95": test.get("map50_95", validation.get("map50_95")),
        "model_performance_score": score.get("value"),
        "per_class": test.get("per_class", {}),
        "training": evaluation.get("training"),
        "validation": validation,
        "test": test,
    }
