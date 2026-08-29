from fastapi import APIRouter, HTTPException, Query

from app.db.mongo import get_store
from app.schemas.analysis import AnalysisRecord

router = APIRouter(tags=["history"])


@router.get("/history", response_model=list[AnalysisRecord])
async def list_history(limit: int = Query(default=50, le=200)) -> list[AnalysisRecord]:
    store = get_store()
    items = await store.list_analyses(limit=limit)
    return [AnalysisRecord(**item) for item in items]


@router.get("/analysis/{analysis_id}", response_model=AnalysisRecord)
async def get_analysis(analysis_id: str) -> AnalysisRecord:
    store = get_store()
    item = await store.get_analysis(analysis_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return AnalysisRecord(**item)


@router.delete("/analysis/{analysis_id}")
async def delete_analysis(analysis_id: str) -> dict:
    store = get_store()
    deleted = await store.delete_analysis(analysis_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return {"deleted": True, "id": analysis_id}
