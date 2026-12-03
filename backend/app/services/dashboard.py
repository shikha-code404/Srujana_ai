"""Assembles one station's operator dashboard for the current local day."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.models import ChargingSession, Reservation, Station, UnmetRequest, User
from app.models.enums import ReservationStatus
from app.schemas.dashboard import (
    BoardCharger,
    BoardReservation,
    BoardSession,
    DashboardOut,
    ExpansionOut,
    HourOut,
    KpiOut,
    UnmetOut,
)
from app.services import metrics
from app.services.availability import slot_end, slot_start

SHOWN = (ReservationStatus.BOOKED, ReservationStatus.CHECKED_IN, ReservationStatus.COMPLETED)
UNMET_WINDOW = timedelta(days=7)
UNMET_LIMIT = 50
# Late in the evening, bookings just past midnight still belong on the board.
LOOK_AHEAD = timedelta(hours=3)


def day_bounds(now: datetime) -> tuple[datetime, datetime]:
    start = clock.local(now).replace(hour=0, minute=0, second=0, microsecond=0)
    start = start.astimezone(UTC)  # local midnight, expressed like every other timestamp
    return start, start + timedelta(days=1)


def build(db: Session, station: Station) -> DashboardOut:
    now = clock.now()
    day_start, day_end = day_bounds(now)
    chargers = list(station.chargers)
    ids = [c.id for c in chargers]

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
    suggested_ids = {u.suggested_station_id for u in unmet if u.suggested_station_id}
    names = dict(
        db.execute(select(Station.id, Station.name).where(Station.id.in_(suggested_ids))).all()
    )

    peak_pct, peak_at = metrics.peak_half_hour(occupied, len(chargers), day_start)
    reason = metrics.expansion_reason(len(unmet), peak_pct)

    hourly = []
    for hour in range(24):
        start = day_start + timedelta(hours=hour)
        end = start + timedelta(hours=1)
        hourly.append(
            HourOut(
                hour=hour,
                utilisation_pct=metrics.utilisation_pct(used, len(chargers), start, min(end, now)),
                revenue=metrics.revenue_between(used, start, end),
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
            unmet_7d=len(unmet),
            peak_occupancy_pct=peak_pct,
            peak_at=peak_at,
        ),
        chargers=[
            BoardCharger(
                id=c.id,
                code=c.code,
                charger_type=c.charger_type,
                power_kw=c.power_kw,
                connector=c.connector,
                price_per_kwh=float(c.price_per_kwh),
                status=c.status,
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
        unmet=[
            UnmetOut(
                id=u.id,
                created_at=u.created_at,
                slot_start=u.requested_slot.lower,
                slot_end=u.requested_slot.upper,
                connector=u.connector,
                reason=u.reason,
                suggested_station_name=names.get(u.suggested_station_id),
            )
            for u in unmet[:UNMET_LIMIT]
        ],
        expansion=ExpansionOut(suggested=reason is not None, reason=reason),
    )
