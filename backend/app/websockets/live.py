"""/ws/live: forwards Redis events to browsers, optionally for one station."""

import asyncio
import contextlib
import json
import logging

import redis.asyncio as aioredis
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from redis.exceptions import RedisError

from app.core.config import get_settings
from app.services.events import CHANNEL

log = logging.getLogger(__name__)
router = APIRouter()


async def _forward(websocket: WebSocket, pubsub, station_id: int | None) -> None:
    async for item in pubsub.listen():
        if item["type"] != "message":
            continue
        event = json.loads(item["data"])
        if station_id is None or event.get("station_id") == station_id:
            await websocket.send_json(event)


async def _until_closed(websocket: WebSocket) -> None:
    with contextlib.suppress(WebSocketDisconnect):
        while True:
            await websocket.receive_text()


@router.websocket("/ws/live")
async def live(websocket: WebSocket, station_id: int | None = None) -> None:
    client = aioredis.from_url(get_settings().REDIS_URL, socket_connect_timeout=2)
    try:
        async with client.pubsub() as pubsub:
            await pubsub.subscribe(CHANNEL)
            await websocket.accept()
            tasks = [
                asyncio.create_task(_forward(websocket, pubsub, station_id)),
                asyncio.create_task(_until_closed(websocket)),
            ]
            done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            for task in pending:
                task.cancel()
            await asyncio.gather(*pending, return_exceptions=True)
            for task in done:
                task.result()
    except WebSocketDisconnect:
        pass
    except RedisError as exc:
        log.warning("live feed unavailable: %s", exc)
        with contextlib.suppress(RuntimeError):
            await websocket.close(code=1011)
    finally:
        await client.aclose()
