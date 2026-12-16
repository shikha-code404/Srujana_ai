"""Search for a map origin without depending on the charger inventory."""

import logging
from datetime import UTC, datetime
from urllib.parse import quote

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator

from app.api.deps import CurrentUser
from app.core.config import get_settings
from app.services.route_planning import supported_point
from app.services.traffic import store as tomtom_quota

router = APIRouter()
log = logging.getLogger(__name__)

SOUTH, WEST, NORTH, EAST = 18.25, 72.69, 19.26, 74.14
RESULT_LIMIT = 6


class PlaceQuery(BaseModel):
    query: str = Field(min_length=3, max_length=160)

    @field_validator("query", mode="before")
    @classmethod
    def strip_query(cls, value):
        return " ".join(value.split()) if isinstance(value, str) else value


class PlaceMatch(BaseModel):
    name: str
    address: str
    lat: float
    lng: float


def parse_results(payload: dict) -> list[PlaceMatch]:
    matches = []
    seen = set()
    for result in payload["results"]:
        try:
            lat, lng = float(result["position"]["lat"]), float(result["position"]["lon"])
            if not (SOUTH <= lat <= NORTH and WEST <= lng <= EAST):
                continue
            if not supported_point((lat, lng), "intercity"):
                continue
            address = result["address"]["freeformAddress"].strip()
            name = (result.get("poi", {}).get("name") or address).strip()
        except (KeyError, TypeError, ValueError, AttributeError):
            continue
        key = (name.casefold(), round(lat, 5), round(lng, 5))
        if not name or key in seen:
            continue
        seen.add(key)
        matches.append(PlaceMatch(name=name, address=address, lat=lat, lng=lng))
        if len(matches) == RESULT_LIMIT:
            break
    return matches


@router.post("/places/search", response_model=list[PlaceMatch])
def search_places(body: PlaceQuery, _user: CurrentUser):
    settings = get_settings()
    key = settings.TOMTOM_API_KEY.get_secret_value() if settings.TOMTOM_API_KEY else ""
    if not key:
        raise HTTPException(503, "Address search is unavailable. Try a suggested place.")

    try:
        calls = tomtom_quota.count_call(datetime.now(UTC).date().isoformat())
    except Exception as error:
        log.warning("tomtom place search quota unavailable: %s", type(error).__name__)
        raise HTTPException(503, "Place search is temporarily unavailable.") from None
    if calls > settings.TOMTOM_DAILY_SOFT_LIMIT:
        raise HTTPException(
            429, "Address search has reached its daily limit. Try a suggested place."
        )

    try:
        response = httpx.get(
            f"https://api.tomtom.com/search/2/search/{quote(body.query, safe='')}.json",
            params={
                "key": key,
                "countrySet": "IN",
                "limit": RESULT_LIMIT,
                "topLeft": f"{NORTH},{WEST}",
                "btmRight": f"{SOUTH},{EAST}",
            },
            timeout=5,
        )
        response.raise_for_status()
        return parse_results(response.json())
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
        # HTTP errors can contain the address and API key in their URL.
        log.warning("tomtom place search error: %s", type(error).__name__)
        raise HTTPException(503, "Address search is temporarily unavailable.") from None
