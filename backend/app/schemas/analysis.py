"""Pydantic models for the room-analysis API surface."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

TidinessLabel = Literal["TIDY", "MOSTLY_TIDY", "UNORGANIZED"]
ObjectStatus = Literal["proper", "misplaced", "needs_attention", "not_detected"]


class BoundingBox(BaseModel):
    x0: float
    y0: float
    x1: float
    y1: float


class DetectedObject(BaseModel):
    label: str
    class_id: int
    status: ObjectStatus
    confidence: float = Field(ge=0.0, le=1.0)
    box: BoundingBox | None = None
    reason: str | None = None


class AnalysisResult(BaseModel):
    id: str | None = None
    status: TidinessLabel
    overall_score: float = Field(ge=0.0, le=100.0)
    confidence: float = Field(ge=0.0, le=1.0)
    objects: list[DetectedObject]
    issues: list[str]
    recommendations: list[str]
    image_path: str
    annotated_image_path: str | None = None
    is_demo: bool
    created_at: datetime = Field(default_factory=datetime.utcnow)


class AnalysisRecord(AnalysisResult):
    """Same as AnalysisResult but always carries a persisted id."""

    id: str


class AnalysisListItem(BaseModel):
    id: str
    status: TidinessLabel
    overall_score: float
    confidence: float
    image_path: str
    is_demo: bool
    created_at: datetime


class HealthResponse(BaseModel):
    status: Literal["ok"]
    demo_mode: bool
    mongo_connected: bool
    model_loaded: bool
