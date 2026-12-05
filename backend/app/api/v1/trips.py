from datetime import timedelta
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUser, DbSession
from app.core import clock
from app.models import Station
from app.services.compatibility import active_vehicle, matches
from app.services.trip_estimates import wait_minutes

router = APIRouter()


class TripInput(BaseModel):
    origin_lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    origin_lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    destination_lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    destination_lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    mode: Literal["pune", "intercity"] = "pune"
    battery_percent: float = Field(gt=0, le=100, allow_inf_nan=False)
    full_range_km: float = Field(gt=0, le=1500, allow_inf_nan=False)
    average_speed_kmh: float = Field(ge=10, le=80, allow_inf_nan=False)
    permitted_road_distance_km: float | None = Field(
        default=None, gt=0, le=500, allow_inf_nan=False
    )


class StopOut(BaseModel):
    station_id: int
    name: str
    detour_km: float
    price_per_kwh: float
    charging_minutes: int | None
    predicted_wait_minutes: int | None
    availability: str
    reason: str


class TripOut(BaseModel):
    road_distance_km: float
    travel_minutes: int
    reachable_km: float
    enough_range: bool
    distance_source: str
    stops: list[StopOut]
    assumptions: str


def road_distance(points: list[tuple[float, float]]) -> float:
    coords = ";".join(f"{lng},{lat}" for lat, lng in points)
    try:
        response = httpx.get(
            f"https://router.project-osrm.org/route/v1/driving/{coords}",
            params={"overview": "false", "steps": "false"},
            timeout=8,
        )
        response.raise_for_status()
        payload = response.json()
        if payload.get("code") != "Ok":
            raise ValueError("No road route")
        return float(payload["routes"][0]["distance"]) / 1000
    except (httpx.HTTPError, ValueError, KeyError, IndexError) as error:
        raise HTTPException(
            503, "Road routing unavailable. Enter a checked road distance to continue."
        ) from error


@router.post("/trips", response_model=TripOut)
def plan_trip(body: TripInput, db: DbSession, user: CurrentUser):
    vehicle = active_vehicle(db, user.id)
    two_wheeler = vehicle is not None and vehicle.vehicle_class == "2W"
    if two_wheeler and body.mode == "intercity":
        raise HTTPException(
            422, "Two-wheelers cannot use the expressway. Plan a permitted Pune route instead."
        )
    if two_wheeler and body.permitted_road_distance_km is None:
        raise HTTPException(422, "Enter a checked distance for a permitted two-wheeler road route.")
    origin = (body.origin_lat, body.origin_lng)
    destination = (body.destination_lat, body.destination_lng)
    manual = body.permitted_road_distance_km is not None
    distance = body.permitted_road_distance_km if manual else road_distance([origin, destination])
    reachable = body.full_range_km * max(0, body.battery_percent - 15) / 100
    stops = []
    if not manual:
        # Public routing is called only for three nearby candidates to bound latency and usage.
        from sqlalchemy import func

        point = func.ST_SetSRID(func.ST_MakePoint(body.origin_lng, body.origin_lat), 4326)
        stations = db.scalars(
            select(Station)
            .where(Station.is_active)
            .order_by(func.ST_Distance(Station.location, point))
            .options(selectinload(Station.chargers))
        ).all()
        candidates = [s for s in stations if any(matches(c, vehicle) for c in s.chargers)][:3]
        for station in candidates:
            lat, lng = db.execute(
                select(func.ST_Y(station.location), func.ST_X(station.location))
            ).one()
            try:
                first_leg = road_distance([origin, (lat, lng)])
                if first_leg > reachable:
                    continue
                via = road_distance([origin, (lat, lng), destination])
            except HTTPException:
                continue
            suitable = [
                c
                for c in station.chargers
                if matches(c, vehicle) and c.status not in ("faulty", "offline")
            ]
            if not suitable:
                continue
            arrival = clock.now() + timedelta(minutes=first_leg / body.average_speed_kmh * 60)
            waits = {c.id: wait_minutes(db, c, arrival, 30) for c in suitable}
            charger = min(
                suitable,
                key=lambda c: (
                    waits[c.id] is None,
                    waits[c.id] if waits[c.id] is not None else 10000,
                    c.price_per_kwh,
                ),
            )
            rate = None
            if vehicle:
                limit = vehicle.max_ac_kw if charger.charger_type == "AC" else vehicle.max_dc_kw
                rate = min(charger.power_kw, limit) if limit else None
            minutes = None
            if vehicle and vehicle.battery_kwh and rate:
                # Energy estimate includes an explicit taper/loss allowance, without estimating SOH.
                arrival_soc = max(0, body.battery_percent - first_leg / body.full_range_km * 100)
                energy = vehicle.battery_kwh * max(0, 80 - arrival_soc) / 100
                minutes = round(energy / rate * 60 * 1.2)
            stops.append(
                StopOut(
                    station_id=station.id,
                    name=station.name,
                    detour_km=round(max(0, via - distance), 1),
                    price_per_kwh=float(charger.price_per_kwh),
                    charging_minutes=minutes,
                    predicted_wait_minutes=wait_minutes(
                        db, charger, arrival, max(1, minutes or 30)
                    ),
                    availability="Available now; slot subject to booking"
                    if charger.status == "available"
                    else "In use; waiting time unverified",
                    reason="Matches your vehicle and is reachable with reserve"
                    if vehicle
                    else "Confirm connector support in your vehicle profile before booking",
                )
            )
        stops.sort(
            key=lambda s: (
                s.predicted_wait_minutes is None,
                s.detour_km / body.average_speed_kmh * 60
                + (s.predicted_wait_minutes or 0)
                + (s.charging_minutes or 30),
                s.detour_km,
                s.price_per_kwh,
                s.charging_minutes or 10000,
            )
        )
    return TripOut(
        road_distance_km=round(distance, 1),
        travel_minutes=round(distance / body.average_speed_kmh * 60),
        reachable_km=round(reachable, 1),
        enough_range=distance <= reachable,
        distance_source="Driver-entered road distance" if manual else "OSRM road route",
        stops=stops,
        assumptions="15% reserve. ETA uses your average speed; traffic is unmeasured. "
        "Charge times target 80% with 20% taper/loss allowance "
        "when vehicle capacity and limits are known. "
        "Wait estimates use recorded sessions and reservations "
        "and assume 30 minutes if charge duration "
        "is unknown. Current full-charge range already includes battery ageing.",
    )
