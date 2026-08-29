"""Orchestrates one room-image analysis: validate -> save -> detect -> analyze -> persist."""
from __future__ import annotations

import logging
import uuid
from datetime import datetime
from pathlib import Path

from fastapi import UploadFile

from app.ai import demo_data, detector
from app.ai.analyzer import analyze_room
from app.core.config import Settings
from app.db.mongo import get_store

logger = logging.getLogger("room_tidiness.analysis")


class InvalidImageError(ValueError):
    pass


def safe_filename(original_name: str) -> str:
    ext = Path(original_name).suffix.lower()
    return f"{uuid.uuid4().hex}{ext}"


async def validate_and_save_upload(upload: UploadFile, settings: Settings) -> Path:
    ext = Path(upload.filename or "").suffix.lower()
    if ext not in settings.allowed_extensions:
        raise InvalidImageError(
            f"Unsupported file type '{ext}'. Allowed: {', '.join(settings.allowed_extensions)}"
        )

    contents = await upload.read()
    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    if len(contents) > max_bytes:
        raise InvalidImageError(f"File too large ({len(contents) / 1e6:.1f} MB). Max {settings.max_upload_size_mb} MB.")
    if len(contents) == 0:
        raise InvalidImageError("Uploaded file is empty.")

    # Validate it's actually a decodable image, not just a renamed file.
    try:
        from PIL import Image
        import io

        with Image.open(io.BytesIO(contents)) as img:
            img.verify()
    except Exception as exc:
        raise InvalidImageError(f"File is not a valid image: {exc}") from exc

    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    dest = settings.upload_dir / safe_filename(upload.filename or "upload")
    dest.write_bytes(contents)
    return dest


async def run_analysis(image_path: Path, settings: Settings) -> dict:
    """Runs detection + spatial analysis, returns a dict ready to be
    validated against schemas.analysis.AnalysisResult."""

    if settings.demo_mode:
        result = demo_data.get_demo_analysis()
        result["image_path"] = str(image_path.relative_to(settings.repo_root))
        result["annotated_image_path"] = None
        result["is_demo"] = True
        result["created_at"] = datetime.utcnow()
    else:
        if not detector.is_model_available(settings):
            raise detector.ModelNotAvailableError(
                "No trained model available at models/best.pt. Run the training pipeline "
                "(see training/README.md) or set DEMO_MODE=true."
            )
        detections, img_w, img_h, _names = detector.run_inference(image_path, settings)

        annotated_path = settings.upload_dir / f"annotated_{image_path.name}"
        detector.draw_annotated_image(image_path, detections, annotated_path)

        analysis = analyze_room(detections, img_w, img_h, settings)
        result = dict(analysis)
        result["image_path"] = str(image_path.relative_to(settings.repo_root))
        result["annotated_image_path"] = str(annotated_path.relative_to(settings.repo_root))
        result["is_demo"] = False
        result["created_at"] = datetime.utcnow()

    store = get_store()
    doc = dict(result)
    doc["created_at"] = doc["created_at"].isoformat()
    doc_id = await store.insert_analysis(doc)
    result["id"] = doc_id
    return result
