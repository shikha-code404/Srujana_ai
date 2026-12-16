from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query

from app.api.deps import DbSession, OptionalUser
from app.models.enums import Connector
from app.repositories import stations as stations_repo
from app.repositories.stations import StationRow
from app.schemas.station import ChargerOut, StationDetail, StationSummary
from app.services.compatibility import active_vehicle, matches
from app.services.mapped_amenities import mapped_amenities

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
    rating = amenities_rating(s.nearby_places)
    if rating == "Not assessed":
        mapped, _ = mapped_amenities(s.name, row.lat, row.lng)
        count = len({place["category"] for place in mapped})
        if count:
            rating = "Good mapped coverage" if count >= 2 else "Limited mapped coverage"
    return {
        "id": s.id,
        "operator_id": s.operator_id,
        "operator_name": row.operator_name.removesuffix(" (sample)"),
        "name": s.name.removesuffix(" (sample)"),
        "short_name": s.short_name,
        "address": s.address,
        "lat": row.lat,
        "lng": row.lng,
        "corridor_km": s.corridor_km,
        "amenities": s.amenities,
        "distance_km": None if row.distance_m is None else round(row.distance_m / 1000, 3),
        "charger_count": row.charger_count,
        "free_charger_count": row.free_charger_count,
        "amenities_rating": rating,
    }


def amenities_rating(places: list[dict]) -> str:
    from datetime import date

    eligible = [
        p
        for p in places
        if p["walk_minutes"] <= 10
        and p["visit_minutes"] + 2 * p["walk_minutes"] <= 90
        and (date.today() - date.fromisoformat(p["checked_on"])).days <= 90
    ]
    if not eligible:
        return "Not assessed"
    return "Good" if len({p["category"] for p in eligible}) >= 2 else "Basic"


@router.get("", response_model=list[StationSummary])
def list_stations(
    db: DbSession,
    user: OptionalUser,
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
    vehicle = active_vehicle(db, user.id if user else None)
    result = []
    for row in rows:
        chargers = [
            c
            for c in row.station.chargers
            if matches(c, vehicle)
            and (connector is None or c.connector == connector)
            and (min_power_kw is None or c.power_kw >= min_power_kw)
        ]
        if vehicle is not None and not chargers:
            continue
        summary = _summary(row)
        summary.update(
            charger_count=len(chargers),
            free_charger_count=sum(c.status == "available" for c in chargers),
            price_from=min((float(c.price_per_kwh) for c in chargers), default=None),
            compatibility_label="Matches your vehicle"
            if vehicle
            else "Add your vehicle to check compatibility",
        )
        result.append(StationSummary(**summary))
    return result


@router.get("/{station_id}", response_model=StationDetail)
def get_station(station_id: int, db: DbSession, user: OptionalUser) -> StationDetail:
    row = stations_repo.get_station(db, station_id)
    if row is None:
        raise HTTPException(404, "Station not found")
    vehicle = active_vehicle(db, user.id if user else None)
    chargers = [
        ChargerOut.model_validate(c).model_copy(
            update={
                "compatible": matches(c, vehicle)
                if vehicle
                else (False if c.connector.two_wheeler else None)
            }
        )
        for c in row.station.chargers
    ]
    chargers.sort(key=lambda c: c.compatible is False)
    summary = _summary(row)
    suitable = [c for c in row.station.chargers if matches(c, vehicle)]
    summary.update(
        price_from=min((float(c.price_per_kwh) for c in suitable), default=None),
        compatibility_label="Matches your vehicle"
        if vehicle
        else "Add your vehicle to check compatibility",
    )
    mapped, checked_on = mapped_amenities(row.station.name, row.lat, row.lng)
    return StationDetail(
        **summary,
        chargers=chargers,
        nearby_places=row.station.nearby_places,
        mapped_places=mapped,
        mapped_places_checked_on=checked_on,
    )
