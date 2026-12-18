"""Short, opt-in site and destination tips. No user text or coordinates leave the API."""

import re
from collections import deque
from threading import Lock
from time import monotonic
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.api.deps import CurrentUser
from app.core.config import get_settings
from app.models.enums import Role

router = APIRouter()
_calls: deque[float] = deque()
_cache: dict[str, tuple[float, str]] = {}
_lock = Lock()


class SiteFacts(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    kind: Literal["site"]
    unmet: int | None = Field(ge=0, le=10000000)
    chargers: int = Field(ge=0, le=100000)
    utilisation: float | None = Field(ge=0, le=100)


class DestinationFacts(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    kind: Literal["destination"]
    arrival_pct: float = Field(ge=0, le=100)
    requires_charge: bool
    nearest_km: float | None = Field(ge=0, le=2000)
    expected_free: bool


class Advice(BaseModel):
    tip: str | None = None


@router.post("/advice")
def advise(body: SiteFacts | DestinationFacts, user: CurrentUser) -> Advice:
    site = isinstance(body, SiteFacts)
    roles = (Role.PLANNER, Role.ADMIN) if site else (Role.DRIVER,)
    if user.role not in roles:
        raise HTTPException(403, "This recommendation is unavailable for your role.")
    settings = get_settings()
    if not settings.GROQ_API_KEY:
        return Advice()
    facts = body.model_dump_json()
    now = monotonic()
    with _lock:
        cached = _cache.get(facts)
        if cached and now - cached[0] < 600:
            return Advice(tip=cached[1])
        while _calls and now - _calls[0] >= 60:
            _calls.popleft()
        if len(_calls) >= 20:
            return Advice()
        _calls.append(now)
    task = (
        "Recommend a practical next check before adding CCS2 capacity. Unmet requests "
        "cover seven days. Null means unmeasured. Do not predict outcomes."
        if site
        else "Suggest a practical arrival charging check. Never change the route, advise "
        "skipping a charge, or guarantee availability. The app already explains the reserve."
    )
    try:
        response = httpx.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": "Bearer " + settings.GROQ_API_KEY.get_secret_value()},
            json={
                "model": settings.GROQ_MODEL,
                "temperature": 0.1,
                "max_completion_tokens": 90,
                "messages": [
                    {
                        "role": "system",
                        "content": task
                        + " Use the supplied facts only. Give one short action in plain English,"
                        " under 35 words. No headings, numbers, names, links or markdown.",
                    },
                    {"role": "user", "content": facts},
                ],
            },
            timeout=4.0,
        )
        response.raise_for_status()
        tip = response.json()["choices"][0]["message"]["content"]
        if (
            not isinstance(tip, str)
            or not 4 <= len(tip.split()) <= 35
            or len(tip) > 260
            or re.search(r"[0-9<>#*]|https?://", tip)
        ):
            return Advice()
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError):
        return Advice()
    with _lock:
        if len(_cache) >= 256:
            _cache.pop(next(iter(_cache)))
        _cache[facts] = (now, tip.strip())
    return Advice(tip=tip.strip())
