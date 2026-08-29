"""YOLO model loading + inference wrapper.

This is the ONLY module that touches Ultralytics/torch. It is imported
lazily (inside functions, not at module load) so that DEMO_MODE=true can
run the whole backend without ultralytics/torch installed at all.
"""
from __future__ import annotations

import logging
from pathlib import Path

from app.ai.spatial import Box
from app.ai.analyzer import Detection
from app.core.config import Settings

logger = logging.getLogger("room_tidiness.detector")

_model_cache: dict[str, object] = {}


class ModelNotAvailableError(RuntimeError):
    pass


def is_model_available(settings: Settings) -> bool:
    return settings.model_weights.exists()


def load_model(settings: Settings):
    weights = str(settings.model_weights)
    if weights in _model_cache:
        return _model_cache[weights]

    if not settings.model_weights.exists():
        raise ModelNotAvailableError(
            f"No trained model found at {settings.model_weights}. "
            "Run the training pipeline (see training/README.md) or enable DEMO_MODE."
        )
    try:
        from ultralytics import YOLO
    except ImportError as exc:
        raise ModelNotAvailableError(
            "ultralytics is not installed. Run: pip install -r training/requirements-training.txt"
        ) from exc

    logger.info("Loading YOLO model from %s", weights)
    model = YOLO(weights)
    _model_cache[weights] = model
    return model


def class_names_from_model(model) -> dict[int, str]:
    return {int(k): str(v) for k, v in model.names.items()}


def run_inference(image_path: Path, settings: Settings) -> tuple[list[Detection], int, int, dict[int, str]]:
    """Run real YOLO inference on an image file.

    Returns (detections, image_width, image_height, class_names).
    """
    model = load_model(settings)
    names = class_names_from_model(model)

    result = model.predict(
        source=str(image_path),
        conf=settings.detection_confidence,
        iou=settings.detection_iou,
        verbose=False,
    )[0]

    img_h, img_w = result.orig_shape

    detections: list[Detection] = []
    for b in result.boxes:
        class_id = int(b.cls[0])
        conf = float(b.conf[0])
        x0, y0, x1, y1 = (float(v) for v in b.xyxy[0].tolist())
        label = names.get(class_id, str(class_id))
        detections.append(Detection(label=label, class_id=class_id, confidence=conf, box=Box(x0, y0, x1, y1)))

    return detections, img_w, img_h, names


def draw_annotated_image(image_path: Path, detections: list[Detection], out_path: Path) -> None:
    """Draw bounding boxes + label + confidence onto the image and save it."""
    from PIL import Image, ImageDraw, ImageFont

    colors = [
        (231, 76, 60), (52, 152, 219), (46, 204, 113), (241, 196, 15), (155, 89, 182),
    ]
    img = Image.open(image_path).convert("RGB")
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.load_default()
    except Exception:
        font = None

    for det in detections:
        color = colors[det.class_id % len(colors)] if det.class_id >= 0 else (127, 127, 127)
        box = det.box
        draw.rectangle([box.x0, box.y0, box.x1, box.y1], outline=color, width=3)
        label = f"{det.label.upper()} {det.confidence * 100:.0f}%"
        text_w = 7 * len(label) + 8
        draw.rectangle([box.x0, max(0, box.y0 - 16), box.x0 + text_w, box.y0], fill=color)
        draw.text((box.x0 + 4, max(0, box.y0 - 15)), label, fill=(255, 255, 255), font=font)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, quality=92)
