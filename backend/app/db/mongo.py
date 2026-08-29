"""MongoDB connection helper with a graceful in-memory fallback.

If DEMO_MODE is on, or MongoDB is unreachable, the app keeps running using
an in-memory store (`InMemoryStore`) so the API/frontend stay fully
functional for demonstration purposes — analyses just won't survive a
backend restart. This is exposed to the frontend via the `/api/health`
endpoint's `mongo_connected` flag rather than pretended away.
"""
from __future__ import annotations

import itertools
import logging
from typing import Any

from app.core.config import get_settings

logger = logging.getLogger("room_tidiness.db")

_motor_client = None
_db = None
_mongo_available = False


class InMemoryStore:
    """Fallback store used when MongoDB is unavailable or DEMO_MODE is on."""

    def __init__(self) -> None:
        self._analyses: dict[str, dict[str, Any]] = {}
        self._training_runs: dict[str, dict[str, Any]] = {}
        self._id_counter = itertools.count(1)

    def next_id(self) -> str:
        return f"local-{next(self._id_counter)}"

    async def insert_analysis(self, doc: dict[str, Any]) -> str:
        doc_id = doc.get("id") or self.next_id()
        doc["id"] = doc_id
        self._analyses[doc_id] = doc
        return doc_id

    async def list_analyses(self, limit: int = 50) -> list[dict[str, Any]]:
        items = sorted(self._analyses.values(), key=lambda d: d.get("created_at", ""), reverse=True)
        return items[:limit]

    async def get_analysis(self, doc_id: str) -> dict[str, Any] | None:
        return self._analyses.get(doc_id)

    async def delete_analysis(self, doc_id: str) -> bool:
        return self._analyses.pop(doc_id, None) is not None


_store = InMemoryStore()


async def try_connect_mongo() -> bool:
    """Attempt to connect to MongoDB. Returns True if connected."""
    global _motor_client, _db, _mongo_available
    settings = get_settings()
    if settings.demo_mode:
        logger.info("DEMO_MODE is on — skipping MongoDB connection, using in-memory store.")
        return False
    try:
        from motor.motor_asyncio import AsyncIOMotorClient

        client = AsyncIOMotorClient(
            settings.mongo_uri, serverSelectionTimeoutMS=settings.mongo_connect_timeout_ms
        )
        await client.admin.command("ping")
        _motor_client = client
        _db = client[settings.mongo_db_name]
        _mongo_available = True
        logger.info("Connected to MongoDB at %s", settings.mongo_uri)
        return True
    except Exception as exc:  # noqa: BLE001 - want to catch any driver/connection error
        logger.warning("MongoDB unavailable (%s) — falling back to in-memory store.", exc)
        _mongo_available = False
        return False


def is_mongo_connected() -> bool:
    return _mongo_available


def get_store():
    """Returns either the Mongo-backed store or the in-memory fallback.

    Both expose the same async interface: insert_analysis, list_analyses,
    get_analysis, delete_analysis.
    """
    if _mongo_available and _db is not None:
        return MongoStore(_db)
    return _store


class MongoStore:
    def __init__(self, db) -> None:
        self.analyses = db["analyses"]
        self.training_runs = db["training_runs"]
        self.model_metrics = db["model_metrics"]

    async def insert_analysis(self, doc: dict[str, Any]) -> str:
        doc = dict(doc)
        doc.pop("id", None)
        result = await self.analyses.insert_one(doc)
        return str(result.inserted_id)

    async def list_analyses(self, limit: int = 50) -> list[dict[str, Any]]:
        cursor = self.analyses.find().sort("created_at", -1).limit(limit)
        items = []
        async for doc in cursor:
            doc["id"] = str(doc.pop("_id"))
            items.append(doc)
        return items

    async def get_analysis(self, doc_id: str) -> dict[str, Any] | None:
        from bson import ObjectId
        from bson.errors import InvalidId

        try:
            oid = ObjectId(doc_id)
        except InvalidId:
            return None
        doc = await self.analyses.find_one({"_id": oid})
        if doc:
            doc["id"] = str(doc.pop("_id"))
        return doc

    async def delete_analysis(self, doc_id: str) -> bool:
        from bson import ObjectId
        from bson.errors import InvalidId

        try:
            oid = ObjectId(doc_id)
        except InvalidId:
            return False
        result = await self.analyses.delete_one({"_id": oid})
        return result.deleted_count > 0
