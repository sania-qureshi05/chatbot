"""Unit tests for the spatial-relationship tidiness analyzer (no model/DB needed)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ai.analyzer import Detection, analyze_room
from app.ai.spatial import Box
from app.core.config import Settings


def make_settings(**overrides) -> Settings:
    return Settings(_env_file=None, **overrides)


def test_tidy_room_all_proper():
    settings = make_settings()
    detections = [
        Detection("bed_sheet", 0, 0.95, Box(0, 0, 400, 300)),
        Detection("pillow", 1, 0.9, Box(20, 20, 100, 80)),       # overlaps bed_sheet
        Detection("table", 2, 0.96, Box(420, 300, 600, 460)),
        Detection("glass", 3, 0.9, Box(440, 310, 460, 340)),      # overlaps table
        Detection("teacup", 4, 0.88, Box(470, 315, 495, 340)),    # overlaps table
    ]
    result = analyze_room(detections, image_w=640, image_h=480, settings=settings)
    assert result["status"] == "TIDY"
    assert result["overall_score"] >= 80
    statuses = {o["label"]: o["status"] for o in result["objects"]}
    assert all(s == "proper" for s in statuses.values())


def test_misplaced_objects_lower_score():
    settings = make_settings()
    detections = [
        Detection("bed_sheet", 0, 0.9, Box(0, 0, 400, 300)),
        Detection("pillow", 1, 0.8, Box(600, 450, 640, 480)),     # far away -> misplaced
        Detection("table", 2, 0.9, Box(420, 300, 600, 460)),
        Detection("glass", 3, 0.7, Box(10, 470, 30, 480)),        # far from table -> misplaced
        Detection("teacup", 4, 0.6, Box(470, 315, 495, 340)),     # proper
    ]
    result = analyze_room(detections, image_w=640, image_h=480, settings=settings)
    statuses = {o["label"]: o["status"] for o in result["objects"]}
    assert statuses["pillow"] == "misplaced"
    assert statuses["glass"] == "misplaced"
    assert result["status"] in {"MOSTLY_TIDY", "UNORGANIZED"}


def test_no_detections_needs_attention():
    settings = make_settings()
    result = analyze_room([], image_w=640, image_h=480, settings=settings)
    statuses = {o["label"]: o["status"] for o in result["objects"]}
    assert statuses["bed_sheet"] == "needs_attention"
    assert statuses["table"] == "needs_attention"
    assert statuses["pillow"] == "not_detected"
    assert result["status"] == "UNORGANIZED"
