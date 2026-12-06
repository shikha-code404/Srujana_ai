"""Road-network planning with explicit SOC and recorded availability assumptions."""

from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUser, DbSession
from app.core import clock
from app.models import Station
from app.services.compatibility import active_vehicle, matches
from app.services.route_planning import choose_journey, corridor_candidates
from app.services.traffic import live_eta
from app.services.trip_estimates import load_schedules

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
    charger_id: int
    detour_km: float
    price_per_kwh: float
    charging_minutes: int | None
    reserved_minutes: int | None = None
    predicted_wait_minutes: int | None
    arrival_soc: float | None = None
    departure_soc: float | None = None
    energy_kwh: float | None = None
    estimated_cost: float | None = None
    distance_from_previous_km: float | None = None
    arrival_minutes: int | None = None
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
    journey_feasible: bool = False
    total_journey_minutes: int | None = None
    destination_soc: float | None = None
    planned_road_distance_km: float | None = None
    planning_message: str = ""
    route: list[list[float]] = Field(default_factory=list)
    eta_source: Literal["TomTom live traffic", "Driver average speed"] = "Driver average speed"
    traffic_delay_minutes: int | None = None
    no_traffic_minutes: int | None = None


def routing_request(service, points, params):
    coords = ";".join(f"{lng},{lat}" for lat, lng in points)
    try:
        response = httpx.get(
            f"https://router.project-osrm.org/{service}/v1/driving/{coords}",
            params=params,
            timeout=12,
        )
        response.raise_for_status()
        payload = response.json()
        if payload.get("code") != "Ok":
            raise ValueError("No road route")
        return payload
    except (httpx.HTTPError, ValueError, KeyError, IndexError) as error:
        raise HTTPException(
            503, "Road routing unavailable. Enter a checked road distance to continue."
        ) from error


def road_route(points):
    try:
        route = routing_request(
            "route", points, {"overview": "full", "geometries": "geojson", "steps": "false"}
        )["routes"][0]
        distance = float(route["distance"]) / 1000
        geometry = [[float(lng), float(lat)] for lng, lat in route["geometry"]["coordinates"]]
        if distance < 0 or len(geometry) < 2:
            raise ValueError("Invalid route")
        return distance, geometry
    except (ValueError, KeyError, IndexError) as error:
        raise HTTPException(503, "Road routing returned an incomplete route") from error


def road_distance(points):
    return road_route(points)[0]


def road_matrix(points):
    try:
        matrix = routing_request("table", points, {"annotations": "distance"})["distances"]
        if len(matrix) != len(points) or any(len(row) != len(points) for row in matrix):
            raise ValueError("Invalid matrix")
        return [
            [float(value) / 1000 if value is not None else None for value in row] for row in matrix
        ]
    except (ValueError, KeyError, TypeError) as error:
        raise HTTPException(
            503, "Road-network distances unavailable; no complete itinerary can be confirmed"
        ) from error


@router.post("/trips", response_model=TripOut)
def plan_trip(body: TripInput, db: DbSession, user: CurrentUser):
    vehicle = active_vehicle(db, user.id)
    # Two- and three-wheelers are barred from the expressway and need a checked road route.
    light = vehicle is not None and vehicle.vehicle_class in ("2W", "3W")
    if light and body.mode == "intercity":
        raise HTTPException(
            422,
            "Two- and three-wheelers cannot use the expressway. "
            "Plan a permitted Pune route instead.",
        )
    if light and body.permitted_road_distance_km is None:
        raise HTTPException(
            422, "Enter a checked distance for a permitted two- or three-wheeler road route."
        )
    origin, destination = (
        (body.origin_lat, body.origin_lng),
        (body.destination_lat, body.destination_lng),
    )
    manual = body.permitted_road_distance_km is not None
    distance, geometry = (
        (body.permitted_road_distance_km, []) if manual else road_route([origin, destination])
    )
    # Live traffic sets the speed for routed trips; checked manual distances keep the driver's.
    traffic = None if manual else live_eta(origin, destination, clock.now())
    speed = traffic.speed_kmh if traffic else body.average_speed_kmh
    reachable = body.full_range_km * max(0, body.battery_percent - 15) / 100
    enough = distance <= reachable
    result = dict(
        stops=[],
        journey_feasible=enough,
        total_journey_minutes=round(distance / speed * 60) if enough else None,
        destination_soc=round(body.battery_percent - distance / body.full_range_km * 100, 1)
        if enough
        else None,
        planned_road_distance_km=round(distance, 1) if enough else None,
        planning_message="Destination is reachable with 15% reserve."
        if enough
        else "No complete charging itinerary confirmed.",
    )
    if not manual:
        rows = db.execute(
            select(Station, func.ST_Y(Station.location), func.ST_X(Station.location))
            .where(Station.is_active)
            .options(selectinload(Station.chargers))
        ).all()
        candidates = corridor_candidates(rows, geometry, vehicle)
        if candidates:
            points = [origin, *[(lat, lng) for station, lat, lng in candidates], destination]
            try:
                matrix = road_matrix(points)
                schedules = load_schedules(
                    db, [c for s, _, _ in candidates for c in s.chargers if matches(c, vehicle)]
                )
                result = choose_journey(
                    body, vehicle, candidates, matrix, schedules, distance, clock.now(), speed
                )
            except HTTPException:
                if not enough:
                    raise
                result["planning_message"] += (
                    " Charging alternatives unavailable while road-network lookup is offline."
                )
    elif not enough:
        result["planning_message"] = (
            "Checked distance exceeds your reserve range. Select permitted-road stops manually. "
            "This route has no automatic itinerary."
        )
    return TripOut(
        road_distance_km=round(distance, 1),
        travel_minutes=round(distance / speed * 60),
        eta_source="TomTom live traffic" if traffic else "Driver average speed",
        traffic_delay_minutes=round(traffic.delay_minutes) if traffic else None,
        no_traffic_minutes=round(traffic.no_traffic_minutes) if traffic else None,
        reachable_km=round(reachable, 1),
        enough_range=enough,
        distance_source="Driver-entered road distance" if manual else "OSRM road route",
        route=geometry,
        **result,
        assumptions="15% reserve at every stop and destination. "
        + (
            "ETA uses TomTom live traffic at departure; later traffic can differ. "
            if traffic
            else "ETA uses your average speed. Live traffic is unmeasured. "
        )
        + "Charging uses confirmed vehicle limits, 20% time allowance, "
        "10% cost allowance and a 10-minute return/unplug buffer. Recorded schedules predict wait, "
        "assuming drivers leave on time. Unknown occupancy is excluded from confirmed itineraries. "
        "Ranking weighs journey minutes plus 0.05 minute per estimated rupee. "
        "Estimates do not hold slots. Future stops may be outside the two-hour booking window. "
        "Current range already includes ageing. Up to 24 route-wide candidates are evaluated.",
    )
