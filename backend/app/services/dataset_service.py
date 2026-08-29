"""Reads dataset status by reusing training/common.py + check_dataset.py's
logic, so the API and the CLI never disagree about what "ready" means."""
from __future__ import annotations

import sys
from pathlib import Path

from app.core.config import Settings

_TRAINING_DIR = Path(__file__).resolve().parents[3] / "training"
if str(_TRAINING_DIR) not in sys.path:
    sys.path.insert(0, str(_TRAINING_DIR))


def get_dataset_status(settings: Settings) -> dict:
    from common import load_data_yaml  # type: ignore
    from check_dataset import check_split  # type: ignore

    if not settings.data_yaml.exists():
        return {
            "status": "NO DATA",
            "num_train_images": 0,
            "num_val_images": 0,
            "num_test_images": 0,
            "num_classes": 0,
            "class_counts": {},
            "issues_found": 0,
        }

    cfg = load_data_yaml(settings.data_yaml)
    reports = {
        "train": check_split("train", cfg.train_images, cfg.train_labels, cfg.nc),
        "val": check_split("val", cfg.val_images, cfg.val_labels, cfg.nc),
        "test": check_split("test", cfg.test_images, cfg.test_labels, cfg.nc),
    }

    class_counts: dict[str, int] = {}
    total_issues = 0
    for r in reports.values():
        for class_id, count in r.get("class_counts", {}).items():
            name = cfg.names.get(class_id, str(class_id))
            class_counts[name] = class_counts.get(name, 0) + count
        total_issues += (
            len(r.get("missing_labels", []))
            + len(r.get("missing_images_for_labels", []))
            + len(r.get("malformed_lines", []))
            + len(r.get("invalid_class_ids", []))
            + len(r.get("invalid_boxes", []))
        )

    n_train = reports["train"].get("num_images", 0)
    n_val = reports["val"].get("num_images", 0)
    n_test = reports["test"].get("num_images", 0)
    total = n_train + n_val + n_test

    status = "READY" if total > 0 and total_issues == 0 else ("NO DATA" if total == 0 else "ISSUES FOUND")

    return {
        "status": status,
        "num_train_images": n_train,
        "num_val_images": n_val,
        "num_test_images": n_test,
        "num_classes": cfg.nc,
        "class_counts": class_counts,
        "issues_found": total_issues,
    }
