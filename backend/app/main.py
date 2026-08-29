"""FastAPI application entrypoint for the Room Tidiness Detector backend."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api import analyze, dataset, health, history, model
from app.core.config import get_settings
from app.db.mongo import try_connect_mongo

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("room_tidiness")

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    mode = "DEMO_MODE" if settings.demo_mode else "REAL MODEL MODE"
    logger.info("Starting Room Tidiness Detector API in %s", mode)
    connected = await try_connect_mongo()
    if not settings.demo_mode and not connected:
        logger.warning(
            "MongoDB unavailable — analysis history will use an in-memory store and will not persist across restarts."
        )
    yield


app = FastAPI(
    title="Room Tidiness Detector API",
    description="Computer-vision backend that detects room objects (bed sheet, pillow, table, "
                "glass, teacup), analyzes their spatial placement, and scores overall tidiness.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

settings.upload_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(settings.upload_dir)), name="uploads")

if settings.results_dir.exists():
    app.mount("/results", StaticFiles(directory=str(settings.results_dir)), name="results")


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error. Please try again."})


app.include_router(health.router, prefix="/api")
app.include_router(analyze.router, prefix="/api")
app.include_router(history.router, prefix="/api")
app.include_router(model.router, prefix="/api")
app.include_router(dataset.router, prefix="/api")


@app.get("/")
async def root() -> dict:
    return {
        "name": "Room Tidiness Detector API",
        "docs": "/docs",
        "demo_mode": settings.demo_mode,
    }
