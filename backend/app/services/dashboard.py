"""Assembles one station's operator dashboard for the current local day."""

from collections import Counter
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.models import ChargingSession, Reservation, Station, UnmetRequest, User, WalkInArrival
from app.models.enums import ReservationStatus
from app.schemas.dashboard import (
    BoardCharger,
    BoardReservation,
    BoardSession,
    DashboardOut,
    DemandHour,
    ExpansionOut,
    HourOut,
    KpiOut,
    UnmetSummary,
    WalkInArrivalOut,
)
from app.services import metrics
from app.services.availability import slot_end, slot_start

SHOWN = (ReservationStatus.BOOKED, ReservationStatus.CHECKED_IN, ReservationStatus.COMPLETED)
UNMET_WINDOW = timedelta(days=7)
# Late in the evening, bookings just past midnight still belong on the board.
LOOK_AHEAD = timedelta(hours=3)


def day_bounds(now: datetime) -> tuple[datetime, datetime]:
    start = clock.local(now).replace(hour=0, minute=0, second=0, microsecond=0)
    start = start.astimezone(UTC)  # local midnight, expressed like every other timestamp
    return start, start + timedelta(days=1)


def bay_details(charger, latest, now):
    if charger.bay_occupied_since is None:
        return {}
    session, slot = latest if latest else (None, None)
    if session is not None and session.started_at < charger.bay_occupied_since:
        session = None
    finished = session is not None and session.ended_at is not None
    departure = max(session.ended_at, slot.upper if slot else session.ended_at) if finished else now
    return dict(
        bay_release_required=session is None or finished,
        charging_finished=finished,
        overstay_minutes=max(0, int((now - departure).total_seconds() / 60)),
    )


def build(db: Session, station: Station) -> DashboardOut:
    now = clock.now()
    day_start, day_end = day_bounds(now)
    chargers = list(station.chargers)
    ids = [c.id for c in chargers]
    latest_sessions = {
        session.charger_id: (session, slot)
        for session, slot in db.execute(
            select(ChargingSession, Reservation.slot)
            .outerjoin(Reservation, Reservation.id == ChargingSession.reservation_id)
            .where(ChargingSession.charger_id.in_(ids))
            .distinct(ChargingSession.charger_id)
            .order_by(
                ChargingSession.charger_id,
                ChargingSession.started_at.desc(),
                ChargingSession.id.desc(),
            )
        )
    }

    reservations = db.execute(
        select(Reservation, User.name)
        .join(User, User.id == Reservation.user_id)
        .where(
            Reservation.charger_id.in_(ids),
            Reservation.status.in_(SHOWN),
            slot_start() < max(day_end, now + LOOK_AHEAD),
            slot_end() > day_start,
        )
        .order_by(slot_start())
    ).all()
    sessions = db.scalars(
        select(ChargingSession)
        .where(
            ChargingSession.charger_id.in_(ids),
            ChargingSession.started_at < day_end,
            or_(ChargingSession.ended_at.is_(None), ChargingSession.ended_at > day_start),
        )
        .order_by(ChargingSession.started_at)
    ).all()

    # Time actually used so far (open sessions run until now).
    used = [
        metrics.Interval(s.charger_id, s.started_at, s.ended_at or now, float(s.revenue))
        for s in sessions
    ]
    # Time spoken for, including upcoming bookings and the planned end of open sessions.
    occupied = [
        metrics.Interval(r.charger_id, r.slot.lower, r.slot.upper) for r, _ in reservations
    ] + [
        metrics.Interval(
            s.charger_id, s.started_at, s.ended_at or max(s.expected_end_at or now, now)
        )
        for s in sessions
    ]

    unmet = (
        db.execute(
            select(UnmetRequest)
            .where(
                UnmetRequest.station_id == station.id, UnmetRequest.created_at >= now - UNMET_WINDOW
            )
            .order_by(UnmetRequest.created_at.desc(), UnmetRequest.id.desc())
        )
        .scalars()
        .all()
    )
    distinct_requests = {}
    for request in unmet:
        key = (request.user_id, request.connector, request.requested_slot.lower)
        distinct_requests.setdefault(key, request.reason)
    by_reason = Counter(
        (connector, reason) for (_, connector, _), reason in distinct_requests.items()
    )
    by_hour = Counter(clock.local(start).hour for _, _, start in distinct_requests)
    wait_seconds, measured = db.execute(
        select(
            func.avg(func.extract("epoch", ChargingSession.started_at - WalkInArrival.arrived_at)),
            func.count(WalkInArrival.id),
        )
        .join(ChargingSession, ChargingSession.id == WalkInArrival.session_id)
        .where(
            WalkInArrival.station_id == station.id,
            ChargingSession.started_at.between(now - UNMET_WINDOW, now),
        )
    ).one()
    queue = db.scalars(
        select(WalkInArrival)
        .where(
            WalkInArrival.station_id == station.id,
            WalkInArrival.arrived_at >= now - UNMET_WINDOW,
            WalkInArrival.session_id.is_(None),
            WalkInArrival.dismissed_at.is_(None),
        )
        .order_by(WalkInArrival.arrived_at, WalkInArrival.id)
    )

    peak_pct, peak_at = metrics.peak_half_hour(occupied, len(chargers), day_start)
    reason = metrics.expansion_reason(len(distinct_requests), peak_pct)

    hourly = []
    for hour in range(24):
        start = day_start + timedelta(hours=hour)
        end = start + timedelta(hours=1)
        hourly.append(
            HourOut(
                hour=hour,
                utilisation_pct=metrics.utilisation_pct(used, len(chargers), start, min(end, now)),
                revenue=metrics.revenue_between(used, start, end),
                scheduled_pct=metrics.utilisation_pct(occupied, len(chargers), start, end),
            )
        )

    return DashboardOut(
        station_id=station.id,
        station_name=station.name,
        now=now,
        day_start=day_start,
        day_end=day_end,
        kpis=KpiOut(
            utilisation_pct=metrics.utilisation_pct(used, len(chargers), day_start, now),
            revenue=round(sum(float(s.revenue) for s in sessions if s.started_at >= day_start), 2),
            unmet_7d=len(distinct_requests),
            peak_occupancy_pct=peak_pct,
            peak_at=peak_at,
            mean_walk_in_wait_minutes=round(float(wait_seconds) / 60, 1) if measured else None,
            measured_walk_ins_7d=measured,
        ),
        chargers=[
            BoardCharger(
                id=c.id,
                code=c.code,
                charger_type=c.charger_type,
                power_kw=c.power_kw,
                connector=c.connector,
                supported_brands=c.supported_brands,
                supported_models=c.supported_models,
                access_notes=c.access_notes,
                price_per_kwh=float(c.price_per_kwh),
                status=c.status,
                bay_occupied_since=c.bay_occupied_since,
                **bay_details(c, latest_sessions.get(c.id), now),
                reservations=[
                    BoardReservation(
                        id=r.id,
                        start=r.slot.lower,
                        end=r.slot.upper,
                        status=r.status,
                        driver_name=name,
                    )
                    for r, name in reservations
                    if r.charger_id == c.id
                ],
                sessions=[
                    BoardSession(
                        id=s.id,
                        start=s.started_at,
                        end=s.ended_at or max(s.expected_end_at or now, now),
                        open=s.ended_at is None,
                        walk_in=s.is_walk_in,
                        energy_kwh=s.energy_kwh,
                        revenue=float(s.revenue),
                    )
                    for s in sessions
                    if s.charger_id == c.id
                ],
            )
            for c in chargers
        ],
        hourly=hourly,
        walk_in_arrivals=[WalkInArrivalOut.model_validate(arrival) for arrival in queue],
        unmet=[
            UnmetSummary(connector=connector, reason=reason, requests=count)
            for (connector, reason), count in by_reason.most_common()
        ],
        unmet_by_hour=[DemandHour(hour=h, requests=by_hour[h]) for h in range(24)],
        expansion=ExpansionOut(suggested=reason is not None, reason=reason),
    )
