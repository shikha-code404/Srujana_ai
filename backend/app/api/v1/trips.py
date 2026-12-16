"""Road-network planning with explicit SOC and recorded availability assumptions."""

from datetime import timedelta
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUser, DbSession
from app.core import clock
from app.models import Station
from app.services.compatibility import active_vehicle, matches
from app.services.route_planning import (
    choose_journey,
    corridor_candidates,
    km_between,
    supported_point,
)
from app.services.traffic import live_eta
from app.services.trip_estimates import load_schedules

router = APIRouter()


class TripInput(BaseModel):
    depart_at: AwareDatetime | None = None
    route_index: int = Field(default=0, ge=0, le=2)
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
    lat: float
    lng: float
    arrival_at: AwareDatetime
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
    depart_at: AwareDatetime
    route_distances_km: list[float]
    recommendations: list[StopOut]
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


def road_options(points, alternatives=False):
    try:
        params = {"overview": "full", "geometries": "geojson", "steps": "false"}
        if alternatives:
            params["alternatives"] = "true"
        routes = routing_request("route", points, params)["routes"]
        options = []
        for route in routes[:3]:
            distance = float(route["distance"]) / 1000
            geometry = [[float(lng), float(lat)] for lng, lat in route["geometry"]["coordinates"]]
            if distance > 0 and len(geometry) >= 2:
                options.append((distance, geometry))
        if not options:
            raise ValueError("Invalid route")
        return options
    except (ValueError, KeyError, IndexError, TypeError) as error:
        raise HTTPException(503, "Road routing returned an incomplete route") from error


def road_route(points):
    return road_options(points)[0]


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
    for label, point in (("Start", origin), ("Destination", destination)):
        if not supported_point(point, body.mode):
            raise HTTPException(
                422,
                f"{label} is outside the selected service area. "
                "Choose Pune or use the Pune–Mumbai corridor within 20 km of the route.",
            )
    if km_between(origin, destination) < 0.1:
        raise HTTPException(422, "Choose a start and destination at least 100 m apart.")
    now = clock.now()
    if body.depart_at and body.depart_at < now - timedelta(minutes=1):
        raise HTTPException(422, "Choose a future departure time or leave now.")
    departure = max(now, body.depart_at or now)
    manual = body.permitted_road_distance_km is not None
    if manual:
        options = [(body.permitted_road_distance_km, [])]
    elif body.mode == "intercity":
        options = road_options([origin, destination], alternatives=True)
    else:
        options = [road_route([origin, destination])]
    if body.route_index >= len(options):
        raise HTTPException(422, "That route is no longer available. Plan again.")
    distance, geometry = options[body.route_index]
    # Live traffic sets the speed for routed trips; checked manual distances keep the driver's.
    traffic = None if manual or body.route_index else live_eta(origin, destination, departure)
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
    locations = {}
    if not manual:
        rows = db.execute(
            select(Station, func.ST_Y(Station.location), func.ST_X(Station.location))
            .where(Station.is_active)
            .options(selectinload(Station.chargers))
        ).all()
        candidates = [
            (s, lat, lng)
            for s, lat, lng in corridor_candidates(rows, geometry, vehicle)
            if min(km_between((lat, lng), end) for end in (origin, destination)) >= 0.5
        ]
        locations = {s.id: (lat, lng) for s, lat, lng in candidates}
        if candidates:
            points = [origin, *[(lat, lng) for station, lat, lng in candidates], destination]
            try:
                matrix = road_matrix(points)
                matrix[0][-1] = distance
                schedules = load_schedules(
                    db, [c for s, _, _ in candidates for c in s.chargers if matches(c, vehicle)]
                )
                result = choose_journey(
                    body, vehicle, candidates, matrix, schedules, distance, departure, speed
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
    recommendations = result.pop("recommendations", [])
    for stop in [*result["stops"], *recommendations]:
        stop["lat"], stop["lng"] = locations[stop["station_id"]]
        stop["arrival_at"] = departure + timedelta(minutes=stop["arrival_minutes"])
    if not enough and result["journey_feasible"] and result["stops"]:
        via = [locations[s["station_id"]] for s in result["stops"]]
        _, geometry = road_route([origin, *via, destination])
    return TripOut(
        depart_at=departure,
        route_distances_km=[round(d, 1) for d, _ in options],
        recommendations=recommendations,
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
        "Optional stops favor shorter waits and detours, then lower tariffs. "
        "Estimates do not hold slots. Future stops may be outside the two-hour booking window. "
        "Current range already includes ageing. Up to 24 route-wide candidates are evaluated.",
    )
