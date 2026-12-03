from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query

from app.api.deps import DbSession
from app.models.enums import Connector
from app.repositories import stations as stations_repo
from app.repositories.stations import StationRow
from app.schemas.station import ChargerOut, StationDetail, StationSummary

router = APIRouter()


def _parse_near(near: str) -> tuple[float, float]:
    try:
        lat, lng = (float(part) for part in near.split(","))
    except ValueError:
        lat = lng = float("nan")
    # NaN fails both comparisons, so it is rejected here too.
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise HTTPException(422, "near must be 'lat,lng', e.g. 18.52,73.85")
    return lat, lng


def _summary(row: StationRow) -> dict:
    s = row.station
    return {
        "id": s.id,
        "operator_id": s.operator_id,
        "name": s.name,
        "short_name": s.short_name,
        "address": s.address,
        "lat": row.lat,
        "lng": row.lng,
        "corridor_km": s.corridor_km,
        "amenities": s.amenities,
        "distance_km": None if row.distance_m is None else round(row.distance_m / 1000, 3),
        "charger_count": row.charger_count,
        "free_charger_count": row.free_charger_count,
    }


@router.get("", response_model=list[StationSummary])
def list_stations(
    db: DbSession,
    near: Annotated[str | None, Query(description="lat,lng")] = None,
    radius_km: Annotated[float | None, Query(gt=0, le=500)] = None,
    connector: Connector | None = None,
    min_power_kw: Annotated[float | None, Query(gt=0, le=1000)] = None,
    corridor: Literal["pune-mumbai"] | None = None,
) -> list[StationSummary]:
    if radius_km is not None and near is None:
        raise HTTPException(422, "radius_km needs near")
    rows = stations_repo.list_stations(
        db,
        near=_parse_near(near) if near is not None else None,
        radius_km=radius_km,
        connector=connector,
        min_power_kw=min_power_kw,
        corridor_only=corridor is not None,
    )
    return [StationSummary(**_summary(r)) for r in rows]


@router.get("/{station_id}", response_model=StationDetail)
def get_station(station_id: int, db: DbSession) -> StationDetail:
    row = stations_repo.get_station(db, station_id)
    if row is None:
        raise HTTPException(404, "Station not found")
    chargers = [ChargerOut.model_validate(c) for c in row.station.chargers]
    return StationDetail(**_summary(row), chargers=chargers)
