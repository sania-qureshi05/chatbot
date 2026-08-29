from fastapi import APIRouter, Depends, HTTPException

from app.core.config import Settings, get_settings
from app.schemas.model import (
    ClassInfo,
    ModelMetricsResponse,
    ModelStatusResponse,
    TrainingProgressResponse,
    TrainingStartRequest,
    TrainingStartResponse,
)
from app.services import job_runner, model_service

router = APIRouter(prefix="/model", tags=["model"])


@router.get("/status", response_model=ModelStatusResponse)
async def model_status(settings: Settings = Depends(get_settings)) -> ModelStatusResponse:
    return ModelStatusResponse(**model_service.get_model_status(settings))


@router.get("/metrics", response_model=ModelMetricsResponse)
async def model_metrics(settings: Settings = Depends(get_settings)) -> ModelMetricsResponse:
    return ModelMetricsResponse(**model_service.get_model_metrics(settings))


@router.get("/classes", response_model=list[ClassInfo])
async def model_classes(settings: Settings = Depends(get_settings)) -> list[ClassInfo]:
    names = model_service.get_class_names(settings)
    return [ClassInfo(class_id=k, name=v) for k, v in sorted(names.items())]


@router.post("/train", response_model=TrainingStartResponse)
async def start_training(request: TrainingStartRequest, settings: Settings = Depends(get_settings)) -> TrainingStartResponse:
    if settings.demo_mode:
        raise HTTPException(status_code=400, detail="Training is disabled while DEMO_MODE=true. Set DEMO_MODE=false to train.")
    args = [
        "--model", request.model,
        "--epochs", str(request.epochs),
        "--imgsz", str(request.imgsz),
        "--batch", str(request.batch),
    ]
    if request.device:
        args += ["--device", request.device]
    job = await job_runner.start_job("train", args)
    return TrainingStartResponse(training_id=job.id, status=job.status)


@router.post("/validate", response_model=TrainingStartResponse)
async def start_validation(settings: Settings = Depends(get_settings)) -> TrainingStartResponse:
    job = await job_runner.start_job("validate", [])
    return TrainingStartResponse(training_id=job.id, status=job.status)


@router.post("/test", response_model=TrainingStartResponse)
async def start_test(settings: Settings = Depends(get_settings)) -> TrainingStartResponse:
    job = await job_runner.start_job("test", [])
    return TrainingStartResponse(training_id=job.id, status=job.status)


@router.get("/training/{training_id}", response_model=TrainingProgressResponse)
async def training_progress(training_id: str) -> TrainingProgressResponse:
    job = job_runner.get_job(training_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Training job not found")
    return TrainingProgressResponse(
        training_id=job.id,
        status=job.status,
        epoch=job.epoch,
        total_epochs=job.total_epochs,
        metrics=job.metrics,
        log_tail=job.tail(),
        error=job.error,
    )
