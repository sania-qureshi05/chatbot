import logging

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.ai.detector import ModelNotAvailableError
from app.core.config import Settings, get_settings
from app.schemas.analysis import AnalysisResult
from app.services.analysis_service import InvalidImageError, run_analysis, validate_and_save_upload

logger = logging.getLogger("room_tidiness.api.analyze")
router = APIRouter(tags=["analyze"])


@router.post("/analyze", response_model=AnalysisResult)
async def analyze_room_image(
    file: UploadFile = File(...),
    settings: Settings = Depends(get_settings),
) -> AnalysisResult:
    try:
        image_path = await validate_and_save_upload(file, settings)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        result = await run_analysis(image_path, settings)
    except ModelNotAvailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        logger.exception("Inference failed")
        raise HTTPException(status_code=500, detail=f"Analysis failed: {exc}") from exc

    return AnalysisResult(**result)
