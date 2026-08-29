from fastapi import APIRouter, Depends

from app.ai.detector import is_model_available
from app.core.config import Settings, get_settings
from app.db.mongo import is_mongo_connected
from app.schemas.analysis import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health(settings: Settings = Depends(get_settings)) -> HealthResponse:
    return HealthResponse(
        status="ok",
        demo_mode=settings.demo_mode,
        mongo_connected=is_mongo_connected(),
        model_loaded=is_model_available(settings),
    )
