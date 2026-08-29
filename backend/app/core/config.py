"""Application configuration, loaded from environment variables / .env.

Everything the rest of the backend needs to know about file locations,
DEMO_MODE, thresholds and CORS lives here so it is never hard-coded deeper
in the codebase.
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # --- Core mode switch -----------------------------------------------
    # DEMO_MODE=true  -> use predefined DEMO DATA, never touches models/best.pt or MongoDB
    # DEMO_MODE=false -> loads models/best.pt for real YOLO inference and requires MongoDB
    #                    for history persistence (falls back to in-memory if unreachable)
    demo_mode: bool = Field(default=True, alias="DEMO_MODE")

    # --- Paths ------------------------------------------------------------
    repo_root: Path = REPO_ROOT
    upload_dir: Path = Field(default=REPO_ROOT / "uploads", alias="UPLOAD_DIR")
    models_dir: Path = Field(default=REPO_ROOT / "models", alias="MODELS_DIR")
    results_dir: Path = Field(default=REPO_ROOT / "results", alias="RESULTS_DIR")
    dataset_dir: Path = Field(default=REPO_ROOT / "dataset", alias="DATASET_DIR")
    data_yaml: Path = Field(default=REPO_ROOT / "dataset" / "data.yaml", alias="DATA_YAML")
    model_weights: Path = Field(default=REPO_ROOT / "models" / "best.pt", alias="MODEL_WEIGHTS")

    # --- MongoDB ------------------------------------------------------------
    mongo_uri: str = Field(default="mongodb://localhost:27017", alias="MONGO_URI")
    mongo_db_name: str = Field(default="room_tidiness_detector", alias="MONGO_DB_NAME")
    mongo_connect_timeout_ms: int = Field(default=2000, alias="MONGO_CONNECT_TIMEOUT_MS")

    # --- Uploads ------------------------------------------------------------
    max_upload_size_mb: int = Field(default=10, alias="MAX_UPLOAD_SIZE_MB")
    allowed_extensions: tuple[str, ...] = (".jpg", ".jpeg", ".png")

    # --- Inference ------------------------------------------------------------
    detection_confidence: float = Field(default=0.25, alias="DETECTION_CONFIDENCE")
    detection_iou: float = Field(default=0.45, alias="DETECTION_IOU")

    # --- Spatial relationship thresholds (analyzer.py) -----------------------
    near_distance_ratio: float = Field(
        default=0.25, alias="NEAR_DISTANCE_RATIO",
        description="Max center-to-center distance (as a fraction of image diagonal) to count as 'near'",
    )
    min_overlap_ratio: float = Field(
        default=0.10, alias="MIN_OVERLAP_RATIO",
        description="Min IoU-style overlap ratio to count an object as 'on'/'inside' another",
    )

    # --- Tidiness scoring weights (must sum to 1.0) ---------------------------
    weight_bed_sheet: float = Field(default=0.25, alias="WEIGHT_BED_SHEET")
    weight_pillow: float = Field(default=0.20, alias="WEIGHT_PILLOW")
    weight_table: float = Field(default=0.20, alias="WEIGHT_TABLE")
    weight_glass: float = Field(default=0.15, alias="WEIGHT_GLASS")
    weight_teacup: float = Field(default=0.20, alias="WEIGHT_TEACUP")

    # --- Score thresholds -----------------------------------------------------
    tidy_threshold: int = Field(default=80, alias="TIDY_THRESHOLD")
    mostly_tidy_threshold: int = Field(default=60, alias="MOSTLY_TIDY_THRESHOLD")

    # --- CORS -----------------------------------------------------------------
    # Comma-separated list of allowed origins, e.g. "http://localhost:5173,http://127.0.0.1:5173"
    cors_origins_raw: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173", alias="CORS_ORIGINS"
    )

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins_raw.split(",") if origin.strip()]

    @property
    def class_weights(self) -> dict[str, float]:
        return {
            "bed_sheet": self.weight_bed_sheet,
            "pillow": self.weight_pillow,
            "table": self.weight_table,
            "glass": self.weight_glass,
            "teacup": self.weight_teacup,
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()
