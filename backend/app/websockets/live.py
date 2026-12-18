"""/ws/live forwards live events to browsers, optionally for one station."""

import asyncio
import contextlib
import json
import logging
from collections.abc import AsyncIterator

import redis.asyncio as aioredis
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from redis.exceptions import RedisError

from app.core.config import get_settings
from app.services.events import CHANNEL, subscribe_local

log = logging.getLogger(__name__)
router = APIRouter()


async def _redis_events(pubsub) -> AsyncIterator[dict]:
    async for item in pubsub.listen():
        if item["type"] == "message":
            yield json.loads(item["data"])


async def _local_events(queue: asyncio.Queue) -> AsyncIterator[dict]:
    while True:
        yield await queue.get()


async def _forward(
    websocket: WebSocket, events: AsyncIterator[dict], station_id: int | None
) -> None:
    async for event in events:
        if station_id is None or event.get("station_id") == station_id:
            # Browser clients only use this as a refresh signal. Station data is role-checked.
            await websocket.send_json(
                {"type": event["type"], "station_id": event.get("station_id")}
            )


async def _until_closed(websocket: WebSocket) -> None:
    with contextlib.suppress(WebSocketDisconnect):
        while True:
            await websocket.receive_text()


async def _stream(
    websocket: WebSocket, events: AsyncIterator[dict], station_id: int | None
) -> None:
    await websocket.accept()
    tasks = [
        asyncio.create_task(_forward(websocket, events, station_id)),
        asyncio.create_task(_until_closed(websocket)),
    ]
    try:
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            task.result()
    except WebSocketDisconnect:
        pass
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


@router.websocket("/ws/live")
async def live(websocket: WebSocket, station_id: int | None = None) -> None:
    if get_settings().EXHIBITION_MODE:
        import jwt

        offered = websocket.scope.get("subprotocols", [])
        try:
            jwt.decode(
                next(iter(offered), ""),
                get_settings().JWT_SECRET.get_secret_value(),
                algorithms=["HS256"],
                audience="live",
                options={"require": ["exp", "aud", "sub"]},
            )
        except jwt.InvalidTokenError:
            await websocket.close(code=1008)
            return
    url = get_settings().REDIS_URL
    if not url:
        with subscribe_local() as queue:
            await _stream(websocket, _local_events(queue), station_id)
        return

    client = aioredis.from_url(url, socket_connect_timeout=2)
    try:
        async with client.pubsub() as pubsub:
            await pubsub.subscribe(CHANNEL)
            await _stream(websocket, _redis_events(pubsub), station_id)
    except RedisError as exc:
        log.warning("live feed unavailable: %s", exc)
        with contextlib.suppress(RuntimeError):
            await websocket.close(code=1011)
    finally:
        await client.aclose()
