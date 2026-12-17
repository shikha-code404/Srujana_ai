"""Read planner inputs and score cells against the latest operational data."""

from collections import defaultdict
from dataclasses import asdict
from datetime import date, timedelta

import h3
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session, selectinload

from app.core import clock
from app.core.pilot import (
    BACKTEST_MONTHS,
    COMBINED_REGISTRATION_RTO,
    REGISTRATION_DISTRICT,
    REGISTRATION_RTOS,
    REGISTRATION_STATE,
    SAMPLE_RTO,
)
from app.models import EvRegistration, Station
from app.models.enums import VehicleClass
from app.schemas.analytics import (
    ForecastPoint,
    ForecastSeries,
    PaybackAssumptions,
    PlannerStation,
    RegistrationPoint,
    ScorePart,
    SiteRecommendation,
    StationCharger,
)
from app.services.forecasting import backtest_2025, forecast

LOOKBACK = timedelta(days=7)
PAYBACK = PaybackAssumptions(
    capex_inr_per_bay=1_200_000,
    margin_inr_per_kwh=7,
    kwh_per_bay_day_low=90,
    kwh_per_bay_day_high=180,
)

# Which candidate cell each station's activity counts towards.
_NEAREST_CELL = """
    nearest_cell AS (
        SELECT s.id AS station_id, candidate.h3_index
        FROM stations s
        CROSS JOIN LATERAL (
            SELECT c.h3_index FROM cells c
            WHERE ST_DWithin(s.location::geography, c.centroid::geography, 3000)
            ORDER BY ST_Distance(s.location::geography, c.centroid::geography), c.h3_index
            LIMIT 1
        ) candidate
        WHERE s.is_active
    )
"""

_STATION_CELLS = text(f"WITH {_NEAREST_CELL} SELECT station_id, h3_index FROM nearest_cell")

_SITE_SIGNALS = text(f"""
    WITH {_NEAREST_CELL}, capacity AS (
        SELECT n.h3_index, count(*) AS dc_count,
               count(*) FILTER (WHERE ch.connector = 'CCS2') AS ccs_count,
               count(*) FILTER (WHERE ch.connector = 'CCS2' AND ch.power_kw >= 50) AS fast_count
        FROM nearest_cell n JOIN chargers ch ON ch.station_id = n.station_id
        WHERE ch.charger_type = 'DC'
        GROUP BY n.h3_index
    ), unmet AS (
        SELECT n.h3_index,
               count(DISTINCT (u.station_id, u.user_id, lower(u.requested_slot))) AS requests
        FROM nearest_cell n JOIN unmet_requests u ON u.station_id = n.station_id
        WHERE u.created_at >= :since AND u.created_at <= :now AND u.connector = 'CCS2'
        GROUP BY n.h3_index
    ), usage AS (
        SELECT n.h3_index,
               sum(extract(epoch FROM (least(coalesce(s.ended_at, :now), :now)
                   - greatest(s.started_at, :since)))) AS used_seconds,
               avg(greatest(0, extract(epoch FROM (s.started_at - lower(r.slot)))))
                   FILTER (WHERE r.id IS NOT NULL AND s.started_at >= :since) / 60 AS start_delay
        FROM nearest_cell n JOIN chargers ch ON ch.station_id = n.station_id
        JOIN sessions s ON s.charger_id = ch.id
        LEFT JOIN reservations r ON r.id = s.reservation_id
        WHERE ch.connector = 'CCS2' AND s.started_at < :now
              AND coalesce(s.ended_at, :now) > :since
        GROUP BY n.h3_index
    ), walk_in_waits AS (
        SELECT n.h3_index, avg(extract(epoch FROM (s.started_at - a.arrived_at))) / 60 AS minutes,
               count(*) AS measured
        FROM nearest_cell n JOIN walk_in_arrivals a ON a.station_id = n.station_id
        JOIN sessions s ON s.id = a.session_id
        WHERE a.connector = 'CCS2' AND s.started_at BETWEEN :since AND :now
        GROUP BY n.h3_index
    )
    SELECT c.h3_index, c.label, c.district, ST_Y(c.centroid) AS lat, ST_X(c.centroid) AS lng,
           c.traffic_index, c.access_index, coalesce(capacity.fast_count, 0) AS fast_count,
           coalesce(capacity.dc_count, 0) AS dc_count,
           coalesce(capacity.ccs_count, 0) AS ccs_count,
           coalesce(unmet.requests, 0) AS requests,
           coalesce(usage.used_seconds, 0) AS used_seconds, usage.start_delay,
           walk_in_waits.minutes AS walk_in_wait,
           coalesce(walk_in_waits.measured, 0) AS measured_walk_ins
    FROM cells c
    LEFT JOIN capacity USING (h3_index)
    LEFT JOIN unmet USING (h3_index)
    LEFT JOIN usage USING (h3_index)
    LEFT JOIN walk_in_waits USING (h3_index)
    """)


def registration_series(db: Session) -> list[ForecastSeries]:
    records = db.execute(
        select(
            EvRegistration.vehicle_class,
            EvRegistration.rto_code,
            EvRegistration.month,
            EvRegistration.count,
        )
        .where(
            EvRegistration.state == REGISTRATION_STATE,
            EvRegistration.district == REGISTRATION_DISTRICT,
            EvRegistration.rto_code.in_(
                (*REGISTRATION_RTOS, COMBINED_REGISTRATION_RTO, SAMPLE_RTO)
            ),
            EvRegistration.vehicle_class != "other",
        )
        .order_by(EvRegistration.vehicle_class, EvRegistration.month)
    )
    histories: dict[VehicleClass, dict[str, dict[date, int]]] = defaultdict(dict)
    for vehicle, rto, month, count in records:
        histories[vehicle].setdefault(rto, {})[month] = count

    results = []
    for vehicle, inputs in histories.items():
        pune, pimpri = (inputs.get(rto, {}) for rto in REGISTRATION_RTOS)
        individual = {month: pune[month] + pimpri[month] for month in pune.keys() & pimpri.keys()}
        combined = inputs.get(COMBINED_REGISTRATION_RTO, {})
        verified = [series for series in (individual, combined) if BACKTEST_MONTHS.issubset(series)]
        is_sample = not verified
        history = max(verified, key=max) if verified else inputs.get(SAMPLE_RTO, {})
        if not history:
            continue
        validation = backtest_2025(history)
        results.append(
            ForecastSeries(
                district=REGISTRATION_DISTRICT,
                vehicle_class=vehicle,
                sample=is_sample,
                history=[
                    RegistrationPoint(month=month, count=count)
                    for month, count in sorted(history.items())
                ],
                forecast=[ForecastPoint(**asdict(point)) for point in forecast(history)],
                backtest_mae=validation[0] if validation else None,
                seasonal_naive_mae=validation[1] if validation else None,
            )
        )
    return results


def score_parts(
    growth: float | None,
    fast_chargers: int,
    traffic: float | None,
    access: float | None,
    *,
    unmet: int | None = 0,
    utilisation: float | None = 0,
    wait_minutes: float | None = 0,
) -> list[ScorePart]:
    """The drivers of a site score. None means nothing to measure, which scores zero."""

    def part(key, label, value, points, max_points, *, sample_input=False) -> ScorePart:
        return ScorePart(
            key=key,
            label=label,
            points=0 if value is None else points(value),
            max_points=max_points,
            available=value is not None,
            sample_input=sample_input,
        )

    return [
        part("growth", "Forecast 4W growth", growth, lambda v: min(20, max(0, v * 40)), 20),
        part("charger_gap", "Fast-charger gap", fast_chargers, lambda v: 20 / (1 + v), 20),
        part(
            "traffic",
            "Traffic",
            traffic,
            lambda v: 15 * min(1, max(0, v)),
            15,
            sample_input=True,
        ),
        part(
            "access",
            "Accessibility",
            access,
            lambda v: 10 * min(1, max(0, v)),
            10,
            sample_input=True,
        ),
        part("unmet", "Unmet CCS2 requests", unmet, lambda v: min(20, v * 9), 20),
        part("utilisation", "CCS2 utilisation", utilisation, lambda v: 10 * v, 10),
        part("waiting", "Walk-in wait", wait_minutes, lambda v: min(5, max(0, v) / 3), 5),
    ]


def _total(parts: list[ScorePart]) -> float:
    return round(sum(p.points for p in parts), 1)


def site_score(
    growth: float,
    fast_chargers: int,
    traffic: float,
    access: float,
    *,
    unmet: int = 0,
    utilisation: float = 0,
    wait_minutes: float = 0,
) -> float:
    return _total(
        score_parts(
            growth,
            fast_chargers,
            traffic,
            access,
            unmet=unmet,
            utilisation=utilisation,
            wait_minutes=wait_minutes,
        )
    )


def _station_cells(db: Session) -> dict[int, str]:
    return {station_id: index for station_id, index in db.execute(_STATION_CELLS)}


def _payback_years(kwh_per_day: int) -> float:
    yearly_margin = PAYBACK.margin_inr_per_kwh * kwh_per_day * 365
    return round(PAYBACK.capex_inr_per_bay / yearly_margin, 1)


def recommendations(db: Session) -> list[SiteRecommendation]:
    growth = {}
    for series in registration_series(db):
        if (
            series.vehicle_class == VehicleClass.FOUR_W
            and len(series.history) >= 12
            and len(series.forecast) >= 12
        ):
            current = sum(point.count for point in series.history[-12:])
            if current:
                forecast_growth = sum(p.predicted for p in series.forecast[:12]) / current - 1
                growth[series.district] = (
                    forecast_growth,
                    "sample" if series.sample else "vahan",
                    series.history[-1].month,
                )

    now = clock.now()
    since = now - LOOKBACK
    stations = defaultdict(list)
    for station_id, cell in sorted(_station_cells(db).items()):
        stations[cell].append(station_id)
    rows = db.execute(_SITE_SIGNALS, {"now": now, "since": since}).mappings()
    results = []
    for row in rows:
        index = row["h3_index"]
        district_growth, source, through = growth.get(row["district"], (None, "unavailable", None))
        # A cell with no station near it has no way to record demand or use.
        observed = bool(stations.get(index))
        utilisation = (
            min(1, float(row["used_seconds"]) / (LOOKBACK.total_seconds() * row["ccs_count"]))
            if row["ccs_count"]
            else None
        )
        delay = float(row["start_delay"]) if row["start_delay"] is not None else None
        walk_in_wait = float(row["walk_in_wait"]) if row["walk_in_wait"] is not None else None
        parts = score_parts(
            district_growth,
            row["fast_count"],
            row["traffic_index"],
            row["access_index"],
            unmet=row["requests"] if observed else None,
            utilisation=utilisation,
            wait_minutes=walk_in_wait,
        )
        results.append(
            SiteRecommendation(
                h3_index=index,
                label=row["label"] or index,
                district=row["district"],
                lat=row["lat"],
                lng=row["lng"],
                boundary=list(h3.cell_to_boundary(index)) if h3.is_valid_cell(index) else [],
                score=_total(parts),
                projected_4w_growth_pct=round(district_growth * 100, 1)
                if district_growth is not None
                else None,
                nearby_fast_chargers=row["fast_count"],
                unmet_7d=row["requests"],
                utilisation_7d_pct=None if utilisation is None else round(utilisation * 100, 1),
                mean_booking_start_delay_minutes=round(delay, 1) if delay is not None else None,
                mean_walk_in_wait_minutes=round(walk_in_wait, 1)
                if walk_in_wait is not None
                else None,
                measured_walk_ins_7d=row["measured_walk_ins"],
                registration_source=source,
                charger_count=2 if row["requests"] >= 2 else 1,
                power_kw=60,
                payback_years_low=_payback_years(PAYBACK.kwh_per_bay_day_high),
                payback_years_high=_payback_years(PAYBACK.kwh_per_bay_day_low),
                payback_assumptions=PAYBACK,
                score_parts=[p.model_copy(update={"points": round(p.points, 1)}) for p in parts],
                traffic_index=row["traffic_index"],
                access_index=row["access_index"],
                station_ids=stations.get(index, []),
                dc_charger_count=row["dc_count"],
                window_start=since,
                window_end=now,
                registration_through=through,
            )
        )
    return sorted(results, key=lambda site: (-site.score, site.label, site.h3_index))


def charger_map(db: Session) -> list[PlannerStation]:
    rows = db.execute(
        select(Station, func.ST_Y(Station.location), func.ST_X(Station.location))
        .where(Station.is_active)
        .options(selectinload(Station.chargers))
        .order_by(Station.name)
    )
    cells = _station_cells(db)
    return [
        PlannerStation(
            id=s.id,
            name=s.name,
            address=s.address,
            lat=lat,
            lng=lng,
            candidate_h3=cells.get(s.id),
            chargers=[
                StationCharger(
                    id=c.id,
                    code=c.code,
                    charger_type=c.charger_type,
                    connector=c.connector,
                    power_kw=c.power_kw,
                    status=c.status,
                )
                for c in s.chargers
            ],
        )
        for s, lat, lng in rows
    ]
