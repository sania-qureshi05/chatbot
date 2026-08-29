"""Pydantic models for model status / metrics / training endpoints."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel

TrainingStatus = Literal["queued", "running", "completed", "failed"]


class ModelStatusResponse(BaseModel):
    demo_mode: bool
    model_available: bool
    weights_path: str | None
    dataset_status: str
    num_train_images: int
    num_val_images: int
    num_test_images: int
    num_classes: int
    class_names: dict[int, str]


class ModelMetricsResponse(BaseModel):
    model_available: bool
    is_demo_data: bool
    precision: float | None = None
    recall: float | None = None
    f1: float | None = None
    map50: float | None = None
    map50_95: float | None = None
    model_performance_score: float | None = None
    per_class: dict[str, Any] = {}
    training: dict[str, Any] | None = None
    validation: dict[str, Any] | None = None
    test: dict[str, Any] | None = None
    message: str | None = None


class ClassInfo(BaseModel):
    class_id: int
    name: str


class DatasetStatusResponse(BaseModel):
    status: str
    num_train_images: int
    num_val_images: int
    num_test_images: int
    num_classes: int
    class_counts: dict[str, int]
    issues_found: int


class TrainingStartRequest(BaseModel):
    model: str = "yolov8n.pt"
    epochs: int = 50
    imgsz: int = 640
    batch: int = 16
    device: str | None = None


class TrainingStartResponse(BaseModel):
    training_id: str
    status: TrainingStatus


class TrainingProgressResponse(BaseModel):
    training_id: str
    status: TrainingStatus
    epoch: int | None = None
    total_epochs: int | None = None
    metrics: dict[str, Any] = {}
    log_tail: list[str] = []
    error: str | None = None
