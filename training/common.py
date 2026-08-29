"""Shared helpers used by every script in training/.

Kept in one place so class names, paths and small utilities (loading
data.yaml, resolving the dataset root, etc.) are not copy-pasted five times.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA_YAML = REPO_ROOT / "dataset" / "data.yaml"
RESULTS_DIR = REPO_ROOT / "results"
MODELS_DIR = REPO_ROOT / "models"

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


@dataclass
class DatasetConfig:
    """Parsed contents of dataset/data.yaml, with paths made absolute."""

    root: Path
    train_images: Path
    val_images: Path
    test_images: Path
    names: dict[int, str]
    nc: int
    raw: dict[str, Any]

    @property
    def train_labels(self) -> Path:
        return self._labels_for(self.train_images)

    @property
    def val_labels(self) -> Path:
        return self._labels_for(self.val_images)

    @property
    def test_labels(self) -> Path:
        return self._labels_for(self.test_images)

    def _labels_for(self, images_dir: Path) -> Path:
        parts = list(images_dir.parts)
        try:
            idx = len(parts) - 1 - parts[::-1].index("images")
            parts[idx] = "labels"
            return Path(*parts)
        except ValueError:
            return images_dir.parent / "labels" / images_dir.name


def load_data_yaml(path: Path | str = DEFAULT_DATA_YAML) -> DatasetConfig:
    path = Path(path)
    if not path.exists():
        raise FileNotFoundError(
            f"data.yaml not found at {path}. Did you delete dataset/data.yaml?"
        )
    with open(path, "r", encoding="utf-8") as f:
        raw = yaml.safe_load(f) or {}

    root_value = raw.get("path", ".")
    root = (path.parent / root_value).resolve()

    def resolve(rel: str) -> Path:
        p = Path(rel)
        return p if p.is_absolute() else (root / p).resolve()

    names_raw = raw.get("names", {})
    if isinstance(names_raw, list):
        names = {i: str(n) for i, n in enumerate(names_raw)}
    else:
        names = {int(k): str(v) for k, v in names_raw.items()}

    return DatasetConfig(
        root=root,
        train_images=resolve(raw.get("train", "images/train")),
        val_images=resolve(raw.get("val", "images/val")),
        test_images=resolve(raw.get("test", "images/test")),
        names=names,
        nc=int(raw.get("nc", len(names))),
        raw=raw,
    )


def list_images(directory: Path) -> list[Path]:
    if not directory.exists():
        return []
    return sorted(
        p for p in directory.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS
    )


def label_path_for_image(image_path: Path, images_dir: Path, labels_dir: Path) -> Path:
    return labels_dir / (image_path.stem + ".txt")


def parse_yolo_label_line(line: str) -> tuple[int, float, float, float, float] | None:
    """Parse one YOLO label line -> (class_id, xc, yc, w, h), or None if malformed."""
    parts = line.strip().split()
    if len(parts) != 5:
        return None
    try:
        class_id = int(parts[0])
        xc, yc, w, h = (float(p) for p in parts[1:])
    except ValueError:
        return None
    return class_id, xc, yc, w, h


def ensure_dir(path: Path) -> Path:
    path.mkdir(parents=True, exist_ok=True)
    return path


def save_json(path: Path, data: Any) -> None:
    ensure_dir(path.parent)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, default=str)


def write_resolved_data_yaml(cfg: DatasetConfig, out_path: Path | None = None) -> Path:
    """Ultralytics resolves a relative `path:` in data.yaml against the
    process's current working directory, not against the yaml file's own
    location — so a portable `path: .` (see dataset/data.yaml) breaks as
    soon as a script is run from somewhere other than dataset/. To keep
    data.yaml itself portable, every training/*.py script instead hands
    Ultralytics a small generated yaml with fully-resolved absolute paths.
    """
    out_path = out_path or (cfg.root / ".resolved_data.yaml")
    payload = {
        "path": str(cfg.root),
        "train": str(cfg.train_images),
        "val": str(cfg.val_images),
        "test": str(cfg.test_images),
        "nc": cfg.nc,
        "names": cfg.names,
    }
    with open(out_path, "w", encoding="utf-8") as f:
        yaml.safe_dump(payload, f, sort_keys=False)
    return out_path


def find_best_model(models_dir: Path = MODELS_DIR) -> Path | None:
    """Return models/best.pt if it exists, else None."""
    candidate = models_dir / "best.pt"
    return candidate if candidate.exists() else None


def timestamp_dir(base: Path, prefix: str) -> Path:
    from datetime import datetime

    name = f"{prefix}_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
    return ensure_dir(base / name)
