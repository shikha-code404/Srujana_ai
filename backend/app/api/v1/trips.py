"""Road-network planning with explicit SOC and recorded availability assumptions."""

from dataclasses import dataclass
from datetime import timedelta
from math import isfinite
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
from app.services.traffic import LiveEta, live_routes
from app.services.trip_estimates import load_schedules

router = APIRouter()
DESTINATION_RADIUS_KM = 10
DESTINATION_SLOT_MINUTES = 15


class TripInput(BaseModel):
    depart_at: AwareDatetime | None = None
    route_index: int | None = Field(default=None, ge=0, le=2)
    origin_lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    origin_lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    destination_lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    destination_lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    mode: Literal["pune", "intercity"] = "pune"
    battery_percent: float = Field(gt=0, le=100, allow_inf_nan=False)
    full_range_km: float = Field(gt=0, le=1500, allow_inf_nan=False)
    average_speed_kmh: float | None = Field(default=None, ge=10, le=80, allow_inf_nan=False)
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


class DestinationChargerOut(BaseModel):
    station_id: int
    charger_id: int
    name: str
    lat: float
    lng: float
    distance_km: float
    arrival_at: AwareDatetime
    connector: str
    power_kw: float
    availability: Literal["expected_free", "wait_expected", "unconfirmed", "out_of_service"]


class RouteOptionOut(BaseModel):
    distance_km: float
    travel_minutes: int
    traffic_delay_minutes: int | None = None
    enough_range: bool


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
    eta_source: Literal[
        "TomTom live traffic",
        "Road-network estimate",
        "Typical speed estimate",
        "Driver average speed",
    ]
    traffic_delay_minutes: int | None = None
    no_traffic_minutes: int | None = None
    route_options: list[RouteOptionOut]
    selected_route_index: int
    route_recommendation: Literal["least_delay", "shortest_time", "charging", "unconfirmed"]
    destination_chargers: list[DestinationChargerOut] | None = None


@dataclass(frozen=True)
class RoadRoute:
    distance_km: float
    geometry: list[list[float]]
    travel_minutes: float
    traffic: LiveEta | None = None

    @property
    def speed_kmh(self) -> float:
        return self.distance_km * 60 / self.travel_minutes

    @property
    def delay(self) -> float | None:
        return self.traffic.delay_minutes if self.traffic else None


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
            duration = float(route["duration"]) / 60
            geometry = [[float(lng), float(lat)] for lng, lat in route["geometry"]["coordinates"]]
            if (
                isfinite(distance)
                and distance > 0
                and isfinite(duration)
                and duration > 0
                and len(geometry) >= 2
            ):
                options.append(RoadRoute(distance, geometry, duration))
        if not options:
            raise ValueError("Invalid route")
        return options
    except (ValueError, KeyError, IndexError, TypeError) as error:
        raise HTTPException(503, "Road routing returned an incomplete route") from error


def road_route(points):
    return road_options(points)[0]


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


def journey_for_route(body, db, vehicle, rows, origin, destination, option, departure, enough):
    distance = option.distance_km
    result = dict(
        stops=[],
        journey_feasible=enough,
        total_journey_minutes=round(option.travel_minutes) if enough else None,
        destination_soc=round(body.battery_percent - distance / body.full_range_km * 100, 1)
        if enough
        else None,
        planned_road_distance_km=round(distance, 1) if enough else None,
        planning_message="Destination is reachable without charging."
        if enough
        else "No complete charging itinerary confirmed.",
    )
    if not option.geometry:
        if not enough:
            result["planning_message"] = (
                "Checked distance exceeds your reserve range. Select permitted-road stops manually."
            )
        return result

    candidates = [
        (s, lat, lng)
        for s, lat, lng in corridor_candidates(rows, option.geometry, vehicle)
        if min(km_between((lat, lng), end) for end in (origin, destination)) >= 0.5
    ]
    if not candidates:
        return result
    points = [origin, *[(lat, lng) for _, lat, lng in candidates], destination]
    try:
        matrix = road_matrix(points)
    except HTTPException:
        if not enough:
            result["planning_message"] = (
                "Road distances to chargers are unavailable. Try again to check charging stops."
            )
        return result
    matrix[0][-1] = distance
    schedules = load_schedules(
        db, [c for s, _, _ in candidates for c in s.chargers if matches(c, vehicle)]
    )
    planned = choose_journey(
        body, vehicle, candidates, matrix, schedules, distance, departure, option.speed_kmh
    )
    locations = {s.id: (lat, lng) for s, lat, lng in candidates}
    for stop in [*planned["stops"], *planned["recommendations"]]:
        stop["lat"], stop["lng"] = locations[stop["station_id"]]
        stop["arrival_at"] = departure + timedelta(minutes=stop["arrival_minutes"])
    if enough:
        result.update(stops=planned["recommendations"], recommendations=planned["recommendations"])
        return result
    return planned


def destination_chargers(db, rows, vehicle, destination, remaining_km, arrival, speed):
    limit = min(DESTINATION_RADIUS_KM, remaining_km)
    nearby = []
    for station, lat, lng in rows:
        straight_km = km_between(destination, (lat, lng))
        if straight_km <= limit:
            bays = [c for c in station.chargers if matches(c, vehicle)]
            if bays:
                nearby.append((station, lat, lng, bays))
    if not nearby:
        return []
    road_km = []
    for start in range(0, len(nearby), 24):
        points = [(lat, lng) for _, lat, lng, _ in nearby[start : start + 24]]
        road_km.extend(road_matrix([destination, *points])[0][1:])
    schedules = load_schedules(db, [bay for _, _, _, bays in nearby for bay in bays])

    def preference(bay, at_bay):
        if bay.status in ("offline", "faulty"):
            return (3, 0, -bay.power_kw, bay.id)
        wait = schedules[bay.id].wait(at_bay, DESTINATION_SLOT_MINUTES)
        return (2 if wait is None else int(wait > 0), wait or 0, -bay.power_kw, bay.id)

    ranked = []
    for km, (station, lat, lng, bays) in zip(road_km, nearby, strict=True):
        if km is None or not 0 <= km <= limit:
            continue
        at_bay = arrival + timedelta(minutes=km / speed * 60)

        priority, bay = min(
            ((preference(bay, at_bay), bay) for bay in bays), key=lambda item: item[0]
        )
        status = ("expected_free", "wait_expected", "unconfirmed", "out_of_service")[priority[0]]
        ranked.append(
            (
                status != "expected_free",
                km,
                station.id,
                DestinationChargerOut(
                    station_id=station.id,
                    charger_id=bay.id,
                    name=station.name,
                    lat=lat,
                    lng=lng,
                    distance_km=round(km, 1),
                    arrival_at=at_bay,
                    connector=bay.connector,
                    power_kw=bay.power_kw,
                    availability=status,
                ),
            ),
        )
    return [charger for _, _, _, charger in sorted(ranked, key=lambda item: item[:3])[:2]]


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
    manual_distance = body.permitted_road_distance_km
    manual = manual_distance is not None
    if manual_distance is not None:
        speed = body.average_speed_kmh or (35 if body.mode == "pune" else 60)
        options = [RoadRoute(manual_distance, [], manual_distance / speed * 60)]
    else:
        traffic_routes = live_routes(
            origin, destination, departure if body.depart_at and departure > now else None
        )
        options = [
            RoadRoute(r.distance_km, r.geometry, r.travel_minutes, r) for r in traffic_routes
        ] or road_options([origin, destination], alternatives=True)
    if body.route_index is not None and body.route_index >= len(options):
        raise HTTPException(422, "That route is no longer available. Plan again.")

    reachable = body.full_range_km * max(0, body.battery_percent - 15) / 100
    route_order = sorted(
        range(len(options)),
        key=lambda i: (
            options[i].distance_km > reachable,
            options[i].delay if options[i].delay is not None else float("inf"),
            options[i].travel_minutes,
        ),
    )
    if body.route_index is not None:
        route_order = [body.route_index]
    rows = (
        []
        if manual
        else db.execute(
            select(Station, func.ST_Y(Station.location), func.ST_X(Station.location))
            .where(Station.is_active)
            .options(selectinload(Station.chargers))
        ).all()
    )
    plans = []
    for index in route_order:
        option = options[index]
        enough = option.distance_km <= reachable
        plan = journey_for_route(
            body, db, vehicle, rows, origin, destination, option, departure, enough
        )
        plans.append((index, plan))
        if plan["journey_feasible"]:
            break
    index, result = max(
        plans,
        key=lambda item: (item[1]["journey_feasible"], bool(item[1]["stops"])),
    )
    option = options[index]
    distance, geometry, traffic = option.distance_km, option.geometry, option.traffic
    enough = distance <= reachable
    recommendation = "unconfirmed"
    if enough:
        comparable = sum(r.distance_km <= reachable and r.delay is not None for r in options)
        recommendation = (
            "least_delay" if comparable > 1 and option.delay is not None else "shortest_time"
        )
    elif result["journey_feasible"]:
        recommendation = "charging"

    recommendations = result.pop("recommendations", [])
    if recommendation == "charging" and result["stops"]:
        via = [(s["lat"], s["lng"]) for s in result["stops"]]
        try:
            geometry = road_route([origin, *via, destination]).geometry
        except HTTPException:
            geometry = []
    nearby = None
    if enough and not manual:
        try:
            nearby = destination_chargers(
                db,
                rows,
                vehicle,
                destination,
                reachable - distance,
                departure + timedelta(minutes=option.travel_minutes),
                option.speed_kmh,
            )
        except HTTPException:
            pass
    if traffic:
        eta_source = "TomTom live traffic"
    elif not manual:
        eta_source = "Road-network estimate"
    else:
        eta_source = "Driver average speed" if body.average_speed_kmh else "Typical speed estimate"
    return TripOut(
        depart_at=departure,
        route_distances_km=[round(r.distance_km, 1) for r in options],
        route_options=[
            RouteOptionOut(
                distance_km=round(r.distance_km, 1),
                travel_minutes=round(r.travel_minutes),
                traffic_delay_minutes=round(r.delay) if r.delay is not None else None,
                enough_range=r.distance_km <= reachable,
            )
            for r in options
        ],
        selected_route_index=index,
        route_recommendation=recommendation,
        destination_chargers=nearby,
        recommendations=recommendations,
        road_distance_km=round(distance, 1),
        travel_minutes=round(option.travel_minutes),
        eta_source=eta_source,
        traffic_delay_minutes=round(option.delay) if option.delay is not None else None,
        no_traffic_minutes=round(traffic.no_traffic_minutes)
        if traffic and traffic.no_traffic_minutes is not None
        else None,
        reachable_km=round(reachable, 1),
        enough_range=enough,
        distance_source=(
            "Driver-entered road distance"
            if manual
            else "TomTom road route"
            if traffic
            else "OSRM road route"
        ),
        route=geometry,
        **result,
        assumptions="15% reserve at every stop and destination. "
        + (
            "TomTom traffic applies to the direct route at departure. Timings via chargers "
            "use estimated leg times based on the direct route. "
            if traffic
            else "Live traffic is unavailable for this estimate. "
        )
        + "Charging uses confirmed vehicle limits, 20% time allowance, "
        "10% cost allowance and a 10-minute return/unplug buffer. Recorded pilot schedules "
        "estimate availability. Nearby chargers require an estimated 15-minute open window. "
        "Estimates do not hold slots. Future stops may be outside the two-hour booking window.",
    )
