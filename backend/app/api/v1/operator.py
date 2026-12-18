"""Operator actions, limited to the operator's own stations."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from psycopg.errors import UniqueViolation
from sqlalchemy.exc import IntegrityError

from app.api.deps import DbSession, require_role
from app.core import clock
from app.models import Charger, ChargingSession, Station, User, WalkInArrival
from app.models.enums import Role
from app.models.status_event import Maintenance
from app.repositories import operators as operators_repo
from app.schemas.booking import ArrivalCreate, FaultOut, RejectionOut, WalkInCreate, WalkInOut
from app.schemas.dashboard import (
    BayCodeOut,
    BayRelease,
    ChargerCreate,
    DashboardOut,
    OperatorStationOut,
    WalkInArrivalOut,
)
from app.schemas.nearby import NearbyInput
from app.schemas.station import ChargerOut
from app.services import (
    availability,
    bay_codes,
    booking,
    dashboard,
    events,
    faults,
    insights,
    sessions,
    walkin,
)

router = APIRouter()

OperatorUser = Annotated[User, Depends(require_role(Role.OPERATOR))]


def _own_station(db, user: User, station_id: int) -> Station:
    station = db.get(Station, station_id)
    if station is None:
        raise HTTPException(404, "Station not found")
    if not operators_repo.manages(db, user.id, station):
        raise HTTPException(403, "You do not manage this station")
    return station


def _own_charger(db, user: User, charger_id: int) -> Charger:
    charger = db.get(Charger, charger_id)
    if charger is None:
        raise HTTPException(404, "Charger not found")
    _own_station(db, user, charger.station_id)
    return charger


def _lock_arrival(db: DbSession, station_id: int, arrival_id: int) -> WalkInArrival:
    arrival = db.get(WalkInArrival, arrival_id, with_for_update=True)
    if arrival is None or arrival.station_id != station_id:
        raise HTTPException(404, "Walk-in arrival not found")
    return arrival


@router.get("/stations/{station_id}/reliability")
def reliability(station_id: int, db: DbSession, user: OperatorUser) -> list[insights.Health]:
    return insights.reliability(db, _own_station(db, user, station_id))


@router.post("/chargers/{charger_id}/maintenance")
def service(charger_id: int, body: insights.ServiceNote, db: DbSession, user: OperatorUser) -> bool:
    charger = _own_charger(db, user, charger_id)
    db.add(
        Maintenance(
            charger_id=charger.id, operator_user_id=user.id, at=clock.now(), work=body.work.strip()
        )
    )
    events.queue_event(db, "maintenance", charger.station_id, charger_id=charger.id)
    events.commit(db)
    return True


@router.get("/stations", response_model=list[OperatorStationOut])
def my_stations(db: DbSession, user: OperatorUser) -> list[OperatorStationOut]:
    return [
        OperatorStationOut(
            id=s.id, name=s.name, short_name=s.short_name, charger_count=len(s.chargers)
        )
        for s in operators_repo.stations_for(db, user.id)
    ]


@router.post("/chargers/{charger_id}/release-bay", response_model=ChargerOut)
def release_bay(charger_id: int, body: BayRelease, db: DbSession, user: OperatorUser):
    _own_charger(db, user, charger_id)
    charger = availability.lock_charger(db, charger_id)
    try:
        sessions.release_bay(db, charger)
    except ValueError as error:
        raise HTTPException(409, str(error)) from error
    events.commit(db)
    return ChargerOut.model_validate(charger)


@router.get("/stations/{station_id}/dashboard", response_model=DashboardOut)
def station_dashboard(station_id: int, db: DbSession, user: OperatorUser) -> DashboardOut:
    return dashboard.build(db, _own_station(db, user, station_id))


@router.get("/stations/{station_id}/bay-codes", response_model=list[BayCodeOut])
def station_bay_codes(station_id: int, db: DbSession, user: OperatorUser) -> list[BayCodeOut]:
    """The QR text to print at each of the station's bays; drivers scan it to check in."""
    station = _own_station(db, user, station_id)
    return [
        BayCodeOut(
            charger_id=c.id,
            charger_code=c.code,
            connector=c.connector,
            qr_text=bay_codes.code_for(c.id),
        )
        for c in sorted(station.chargers, key=lambda c: c.code)
    ]


@router.post("/stations/{station_id}/chargers", status_code=201)
def add_charger(
    station_id: int, body: ChargerCreate, db: DbSession, user: OperatorUser
) -> ChargerOut:
    station = _own_station(db, user, station_id)
    charger = Charger(
        station_id=station.id, ocpp_id=f"PILOT-{station.id}-{body.code}", **body.model_dump()
    )
    db.add(charger)
    events.queue_event(db, "charger_added", station.id)
    try:
        events.commit(db)
    except IntegrityError as error:
        if isinstance(error.orig, UniqueViolation):
            raise HTTPException(
                409, "A charger with this code already exists at this station"
            ) from error
        raise
    return ChargerOut.model_validate(charger)


@router.post("/stations/{station_id}/walk-in-arrivals", status_code=201)
def record_arrival(
    station_id: int, body: ArrivalCreate, db: DbSession, user: OperatorUser
) -> WalkInArrivalOut:
    station = _own_station(db, user, station_id)
    try:
        details = walkin.arrival_details(body, station)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    arrival = WalkInArrival(station_id=station.id, arrived_at=clock.now(), **details)
    db.add(arrival)
    events.queue_event(db, "walk_in_arrival", station.id)
    events.commit(db)
    return WalkInArrivalOut.model_validate(arrival)


@router.post("/stations/{station_id}/walk-in-arrivals/{arrival_id}/start")
def start_queued_walk_in(
    station_id: int, arrival_id: int, db: DbSession, user: OperatorUser
) -> WalkInOut:
    station = _own_station(db, user, station_id)
    booking.expire_overdue(db)
    events.commit(db)
    arrival = _lock_arrival(db, station.id, arrival_id)
    if arrival.dismissed_at is not None:
        raise HTTPException(409, "This walk-in has left the queue")
    if arrival.session_id is not None:
        session = db.get(ChargingSession, arrival.session_id)
        charger = db.get(Charger, session.charger_id)
        return _walk_in_out(
            walkin.WalkInResult(
                session=session,
                charger=charger,
                predicted_minutes=round(
                    (session.expected_end_at - session.started_at).total_seconds() / 60
                ),
            )
        )
    try:
        model = walkin.find_model(arrival.vehicle_id)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    result = walkin.start_at_station(
        db,
        station,
        arrival.connector,
        arrival.energy_kwh,
        duration=arrival.duration_minutes,
        vehicle=model,
    )
    if result.session is not None:
        arrival.session_id = result.session.id
    events.commit(db)
    return _walk_in_out(result)


@router.post("/stations/{station_id}/walk-in-arrivals/{arrival_id}/dismiss")
def dismiss_walk_in(
    station_id: int, arrival_id: int, db: DbSession, user: OperatorUser
) -> WalkInArrivalOut:
    station = _own_station(db, user, station_id)
    arrival = _lock_arrival(db, station.id, arrival_id)
    if arrival.session_id is not None:
        raise HTTPException(409, "This walk-in started charging")
    if arrival.dismissed_at is None:
        arrival.dismissed_at = clock.now()
        events.queue_event(db, "walk_in_arrival", station.id)
    events.commit(db)
    return WalkInArrivalOut.model_validate(arrival)


@router.post("/stations/{station_id}/walk-ins", response_model=WalkInOut)
def start_walk_in(
    station_id: int, body: WalkInCreate, db: DbSession, user: OperatorUser
) -> WalkInOut:
    station = _own_station(db, user, station_id)
    booking.expire_overdue(db)
    events.commit(db)
    result = walkin.start_at_station(db, station, body.connector, body.energy_kwh)
    events.commit(db)
    return _walk_in_out(result)


def _walk_in_out(result: walkin.WalkInResult) -> WalkInOut:
    session = result.session
    return WalkInOut(
        accepted=session is not None,
        session_id=session.id if session else None,
        charger_id=result.charger.id if result.charger else None,
        charger_code=result.charger.code if result.charger else None,
        predicted_minutes=result.predicted_minutes,
        predicted_end=session.expected_end_at if session else None,
        rejected=[
            RejectionOut(charger_id=r.charger.id, charger_code=r.charger.code, reason=r.reason)
            for r in result.rejected
        ],
    )


@router.post("/chargers/{charger_id}/fault", response_model=FaultOut)
def fault(charger_id: int, db: DbSession, user: OperatorUser) -> FaultOut:
    charger = _own_charger(db, user, charger_id)
    result = faults.report_fault(db, charger.id)
    events.commit(db)
    return FaultOut(
        charger_id=charger.id,
        status=charger.status,
        moved_reservation_ids=[r.id for r in result.moved],
        cancelled_reservation_ids=[r.id for r in result.cancelled],
    )


@router.post("/chargers/{charger_id}/repair", response_model=FaultOut)
def repair(charger_id: int, db: DbSession, user: OperatorUser) -> FaultOut:
    charger = _own_charger(db, user, charger_id)
    charger = availability.lock_charger(db, charger.id)
    if charger.status.value == "faulty":
        db.add(
            Maintenance(
                charger_id=charger.id,
                operator_user_id=user.id,
                at=clock.now(),
                work="Operator confirmed repair",
            )
        )
    faults.repair(db, charger.id)
    events.commit(db)
    return FaultOut(charger_id=charger.id, status=charger.status)


@router.post("/chargers/{charger_id}/support", response_model=ChargerOut)
def edit_charger_support(charger_id: int, body: ChargerCreate, db: DbSession, user: OperatorUser):
    charger = _own_charger(db, user, charger_id)
    if (
        body.code != charger.code
        or body.connector != charger.connector
        or body.charger_type != charger.charger_type
    ):
        raise HTTPException(422, "Charger identity and connector cannot be changed here")
    charger.supported_brands = body.supported_brands
    charger.supported_models = body.supported_models
    charger.access_notes = body.access_notes
    charger.price_per_kwh = body.price_per_kwh
    charger.power_kw = body.power_kw
    events.queue_event(db, "charger_updated", charger.station_id)
    events.commit(db)
    return charger


@router.post("/stations/{station_id}/nearby", response_model=NearbyInput)
def update_nearby(station_id: int, body: NearbyInput, db: DbSession, user: OperatorUser):
    station = _own_station(db, user, station_id)
    station.nearby_places = [place.model_dump(mode="json") for place in body.places]
    events.queue_event(db, "station_updated", station.id)
    events.commit(db)
    return body
