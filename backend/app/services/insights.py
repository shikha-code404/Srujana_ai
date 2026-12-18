"""Replay unmet intervals and evaluate charger status history in the pilot."""

from collections import Counter, defaultdict
from datetime import datetime, timedelta
from heapq import heappop, heappush

from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.core import clock
from app.models import ChargerStatusEvent, ChargingSession, Station, UnmetRequest
from app.models.enums import ChargerStatus, Connector
from app.models.status_event import Maintenance
from app.services.availability import UNUSABLE


class Proposal(BaseModel):
    lat: float = Field(ge=18, le=19.5)
    lng: float = Field(ge=72.8, le=74.6)
    connector: Connector
    bays: int = Field(ge=1, le=100)


class Comparison(BaseModel):
    first: Proposal
    second: Proposal


class Impact(BaseModel):
    nearby: int
    compatible: int
    served: int
    remaining: int


class Area(BaseModel):
    station: str
    lat: float
    lng: float
    requests: int
    reasons: dict[str, int]
    nearby: dict[str, int]
    too_far: int
    connectors: dict[str, int]


class Study(BaseModel):
    total: int
    areas: list[Area]
    first: Impact
    second: Impact


def replay(requests, proposal, distances):
    """Accept in start order. End-exclusive intervals allow adjacent reservations."""
    occupied = []
    driver_until = {}
    nearby = compatible = served = 0
    for request in requests:
        if distances[request.station_id] > 5000:
            continue
        nearby += 1
        if request.connector != proposal.connector:
            continue
        compatible += 1
        slot = request.requested_slot
        if driver_until.get(request.user_id, slot.lower) > slot.lower:
            continue
        while occupied and occupied[0] <= slot.lower:
            heappop(occupied)
        if len(occupied) < proposal.bays:
            heappush(occupied, slot.upper)
            driver_until[request.user_id] = slot.upper
            served += 1
    return Impact(
        nearby=nearby, compatible=compatible, served=served, remaining=len(requests) - served
    )


def study(db, comparison):
    now = clock.now()

    def distance(site):
        point = func.ST_SetSRID(func.ST_MakePoint(site.lng, site.lat), 4326)
        return func.ST_Distance(func.geography(Station.location), func.geography(point))

    rows = db.execute(
        select(
            UnmetRequest,
            Station.name,
            func.ST_Y(Station.location),
            func.ST_X(Station.location),
            distance(comparison.first),
            distance(comparison.second),
        )
        .join(Station, Station.id == UnmetRequest.station_id)
        .where(UnmetRequest.created_at.between(now - timedelta(days=7), now), Station.is_active)
        .order_by(func.lower(UnmetRequest.requested_slot), UnmetRequest.id.desc())
    )
    unique = {}
    places = {}
    first = {}
    second = {}
    grouped = defaultdict(list)
    for item, name, lat, lng, d1, d2 in rows:
        sid = item.station_id
        key = (sid, item.user_id, item.connector, item.requested_slot.lower)
        if key in unique:
            continue
        unique[key] = item
        places[sid] = (name, lat, lng)
        first[sid], second[sid] = d1, d2
        grouped[sid].append(item)
    areas = []
    for sid, items in grouped.items():
        name, lat, lng = places[sid]
        areas.append(
            Area(
                station=name,
                lat=lat,
                lng=lng,
                requests=len(items),
                reasons=Counter(r.reason.value for r in items),
                connectors=Counter(r.connector.value for r in items),
                nearby=Counter(r.nearby_result or "unknown" for r in items),
                too_far=sum(r.too_far for r in items),
            )
        )
    requests = list(unique.values())
    return Study(
        total=len(requests),
        areas=sorted(areas, key=lambda area: -area.requests),
        first=replay(requests, comparison.first, first),
        second=replay(requests, comparison.second, second),
    )


class ServiceNote(BaseModel):
    work: str = Field(min_length=1, max_length=300, pattern=r"\S")


class ServiceRecord(BaseModel):
    at: datetime
    work: str


class Health(BaseModel):
    id: int
    code: str
    uptime: float | None
    observed_hours: float
    faults: int
    failures: dict[str, int]
    sessions: int
    history: list[ServiceRecord]
    alert: str | None


def evaluate(bay, events, closed, history, now):
    since = now - timedelta(days=30)
    start = max(since, events[0].at) if events else now
    down = 0
    last = max(since, history[0].at) if history else since
    recent_down = 0
    faults = []
    outages = []
    for i, event in enumerate(events):
        end = events[i + 1].at if i + 1 < len(events) else now
        if event.status in UNUSABLE:
            down += max(0, (end - max(since, event.at)).total_seconds())
            recent_down += max(0, (end - max(last, event.at)).total_seconds())
        if event.at >= since:
            if event.status == ChargerStatus.FAULTY:
                faults.append(event.at)
            if event.status == ChargerStatus.OFFLINE:
                outages.append(event.at)
    seconds = (now - start).total_seconds()
    failures = [s for s in closed if s.failure_reason]
    recent_seconds = (now - max(last, start)).total_seconds()
    alert = None
    if bay.status in UNUSABLE:
        alert = "Check the current fault or offline connection."
    elif sum(at > last for at in faults) >= 2:
        alert = "Recurring faults. Schedule a diagnostic inspection."
    elif sum(s.ended_at > last for s in failures) >= 2:
        alert = "Repeated interruptions. Review session logs and power supply."
    elif sum(at > last for at in outages) >= 3:
        alert = "Repeated disconnects. Check the network and power supply."
    elif recent_seconds >= 86400 and recent_down / recent_seconds > 0.05:
        alert = "Uptime below 95%. Review downtime and schedule a check."
    return Health(
        id=bay.id,
        code=bay.code,
        uptime=round(100 * (1 - down / seconds), 2) if seconds else None,
        observed_hours=round(seconds / 3600, 1),
        faults=len(faults),
        sessions=len(closed),
        failures=Counter(s.failure_reason for s in failures),
        history=[ServiceRecord(at=h.at, work=h.work) for h in history[:5]],
        alert=alert,
    )


def reliability(db, station):
    now = clock.now()
    since = now - timedelta(days=30)
    ids = [c.id for c in station.chargers]

    def group(query):
        result = defaultdict(list)
        for row in db.scalars(query):
            result[row.charger_id].append(row)
        return result

    event = ChargerStatusEvent
    ranked = (
        select(
            event.id,
            func.row_number()
            .over(partition_by=event.charger_id, order_by=(event.at.desc(), event.id.desc()))
            .label("position"),
        )
        .where(event.charger_id.in_(ids), event.at < since)
        .subquery()
    )
    prior = select(ranked.c.id).where(ranked.c.position == 1)
    events = group(
        select(event)
        .where(
            event.charger_id.in_(ids), event.at <= now, (event.at >= since) | event.id.in_(prior)
        )
        .order_by(event.at, event.id)
    )
    closed = group(
        select(ChargingSession).where(
            ChargingSession.charger_id.in_(ids), ChargingSession.ended_at.between(since, now)
        )
    )
    history = group(
        select(Maintenance)
        .where(Maintenance.charger_id.in_(ids), Maintenance.at <= now)
        .order_by(Maintenance.at.desc(), Maintenance.id.desc())
    )
    return [evaluate(c, events[c.id], closed[c.id], history[c.id], now) for c in station.chargers]
