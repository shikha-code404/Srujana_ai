"""Assembles one station's operator dashboard for the current local day."""

from collections import Counter, defaultdict
from datetime import UTC, datetime, timedelta

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.rules import rules
from app.models import ChargingSession, Reservation, Station, UnmetRequest, User, WalkInArrival
from app.models.enums import ReservationStatus
from app.schemas.dashboard import (
    BayUsage,
    BoardCharger,
    BoardReservation,
    BoardSession,
    DashboardOut,
    DemandHour,
    ExpansionOut,
    HourOut,
    KpiOut,
    StationDay,
    StationOutlook,
    UnmetSummary,
    WalkInActivity,
    WalkInArrivalOut,
)
from app.services import metrics
from app.services.availability import ACTIVE, slot_end, slot_start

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

    # A slow walk-in can run beyond today's timeline. Check the full booking horizon.
    next_starts = dict(
        db.execute(
            select(Reservation.charger_id, func.min(slot_start()))
            .where(
                Reservation.charger_id.in_(ids),
                Reservation.status.in_(ACTIVE),
                slot_end() > now,
            )
            .group_by(Reservation.charger_id)
        ).all()
    )
    driver_label = case(
        (
            User.email.in_(["showcase-traffic@demo.invalid", "december-traffic@evconnect.invalid"]),
            "Advance booking",
        ),
        else_=User.name,
    )
    reservations = db.execute(
        select(Reservation, driver_label)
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

    history_start = day_start - timedelta(days=13)
    unmet = (
        db.execute(
            select(UnmetRequest)
            .where(
                UnmetRequest.station_id == station.id,
                UnmetRequest.created_at.between(min(history_start, now - UNMET_WINDOW), now),
            )
            .order_by(UnmetRequest.created_at.desc(), UnmetRequest.id.desc())
        )
        .scalars()
        .all()
    )
    distinct_requests = {}
    history_requests = {}
    for request in unmet:
        key = (request.user_id, request.connector, request.requested_slot.lower)
        history_requests.setdefault(key, clock.local(request.created_at).date())
        if request.created_at >= now - UNMET_WINDOW:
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
            WalkInArrival.arrived_at.between(now - UNMET_WINDOW, now),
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

    history, outlook, usage, occupancy, simulated = station_trends(
        db, ids, history_start, now, history_requests.values()
    )
    codes = {bay.id: bay.code for bay in chargers}
    activity = db.execute(
        select(WalkInArrival, ChargingSession)
        .join(ChargingSession, ChargingSession.id == WalkInArrival.session_id)
        .where(WalkInArrival.station_id == station.id, ChargingSession.charger_id.in_(ids))
        .order_by(ChargingSession.started_at.desc(), ChargingSession.id.desc())
        .limit(50)
    )
    return DashboardOut(
        walk_in_activity=[
            WalkInActivity(
                **WalkInArrivalOut.model_validate(a).model_dump(),
                bay=codes[s.charger_id],
                started_at=s.started_at,
                ended_at=s.ended_at,
                delivered_kwh=s.energy_kwh,
                amount=s.revenue,
            )
            for a, s in activity
        ],
        history=history,
        bay_usage=usage,
        occupancy_by_hour=occupancy,
        simulated_sessions=simulated,
        outlook=outlook,
        walkin_buffer_minutes=rules.walkin_buffer_minutes,
        walkin_time_factor=rules.walkin_time_factor,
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
                next_reservation_at=next_starts.get(c.id),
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


def station_trends(db, charger_ids, start, now, unmet_days):
    daily = defaultdict(list)
    by_bay = defaultdict(list)
    busy = defaultdict(Counter)
    simulated = 0
    actor = db.scalar(select(User.id).where(User.email == "lonavala-history@evconnect.invalid"))
    # Count only sessions completed by the dashboard time. Upcoming slots earn no revenue.
    for session in db.scalars(
        select(ChargingSession).where(
            ChargingSession.charger_id.in_(charger_ids),
            ChargingSession.ended_at.between(start, now),
        )
    ):
        daily[clock.local(session.ended_at).date()].append(session)
        by_bay[session.charger_id].append(session)
        if actor is not None and session.user_id == actor:
            simulated += 1
        cursor = clock.local(max(start, session.started_at))
        while cursor < session.ended_at:
            boundary = cursor.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
            stop = min(boundary, session.ended_at)
            busy[cursor.date()][cursor.hour] += (stop - cursor).total_seconds()
            cursor = clock.local(stop)
    usage = [
        BayUsage(
            charger_id=cid,
            sessions=len(by_bay[cid]),
            minutes=round(
                sum((s.ended_at - max(start, s.started_at)).total_seconds() for s in by_bay[cid])
                / 60,
                1,
            ),
            revenue=float(sum(s.revenue for s in by_bay[cid])),
        )
        for cid in charger_ids
    ]
    occupancy = []
    for h in range(24):
        elapsed = min(3600, max(0, (now - start).total_seconds() - (13 * 24 + h) * 3600))
        available = (13 * 3600 + elapsed) * len(charger_ids)
        seconds = sum(counts[h] for counts in busy.values())
        occupancy.append(round(min(100, 100 * seconds / available), 2) if available else 0)
    declined = Counter(unmet_days)
    first_day = clock.local(start).date()
    today = clock.local(now).date()
    history = []
    for offset in range(14):
        day = first_day + timedelta(days=offset)
        sessions = daily.get(day, [])
        history.append(
            StationDay(
                day=day,
                completed_sessions=len(sessions),
                unmet_requests=declined[day],
                energy_kwh=round(sum(float(s.energy_kwh) for s in sessions), 2),
                revenue=round(sum(float(s.revenue) for s in sessions), 2),
            )
        )
    tomorrow = today + timedelta(days=1)
    comparable = [
        row
        for row in history
        if row.day < today
        and row.completed_sessions
        and (row.day.weekday() >= 5) == (tomorrow.weekday() >= 5)
    ]
    if len(comparable) < 2:
        return history, None, usage, occupancy, simulated

    totals = [0.0] * 24
    for row in comparable:
        for hour, seconds in busy[row.day].items():
            totals[hour] += min(100, 100 * seconds / (3600 * len(charger_ids)))
    peak = max(range(24), key=totals.__getitem__)
    outlook = StationOutlook(
        day=tomorrow,
        comparison_days=len(comparable),
        peak_hour=peak,
        expected_utilisation_pct=round(totals[peak] / len(comparable), 1),
        average_daily_revenue=round(sum(row.revenue for row in comparable) / len(comparable), 2),
    )
    return history, outlook, usage, occupancy, simulated
