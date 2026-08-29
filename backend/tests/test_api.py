"""Smoke tests for the API surface in DEMO_MODE (no MongoDB / model required)."""
import os
import sys
from pathlib import Path

os.environ.setdefault("DEMO_MODE", "true")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["demo_mode"] is True


def test_model_classes():
    resp = client.get("/api/model/classes")
    assert resp.status_code == 200
    names = {c["name"] for c in resp.json()}
    assert names == {"bed_sheet", "pillow", "table", "glass", "teacup"}


def test_model_metrics_demo():
    resp = client.get("/api/model/metrics")
    assert resp.status_code == 200
    body = resp.json()
    assert body["is_demo_data"] is True
    assert body["map50"] is not None


def test_dataset_status():
    resp = client.get("/api/dataset/status")
    assert resp.status_code == 200
    assert resp.json()["status"] in {"READY", "NO DATA", "ISSUES FOUND"}


def test_analyze_rejects_bad_file():
    resp = client.post("/api/analyze", files={"file": ("test.txt", b"not an image", "text/plain")})
    assert resp.status_code == 400


def test_analyze_demo_mode_returns_result():
    import io

    from PIL import Image

    buf = io.BytesIO()
    Image.new("RGB", (100, 100), color=(200, 200, 200)).save(buf, format="JPEG")
    buf.seek(0)

    resp = client.post("/api/analyze", files={"file": ("room.jpg", buf, "image/jpeg")})
    assert resp.status_code == 200
    body = resp.json()
    assert body["is_demo"] is True
    assert body["status"] in {"TIDY", "MOSTLY_TIDY", "UNORGANIZED"}
    assert len(body["objects"]) == 5


def test_history_lists_after_analyze():
    resp = client.get("/api/history")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)
