from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.model import DatasetStatusResponse
from app.services.dataset_service import get_dataset_status

router = APIRouter(tags=["dataset"])


@router.get("/dataset/status", response_model=DatasetStatusResponse)
async def dataset_status(settings: Settings = Depends(get_settings)) -> DatasetStatusResponse:
    return DatasetStatusResponse(**get_dataset_status(settings))
