"""Read planner inputs and score cells against the latest operational data."""

from collections import defaultdict
from dataclasses import asdict
from datetime import date, timedelta

import h3
from sqlalchemy import func, or_, select, text
from sqlalchemy.orm import Session, selectinload

from app.core import clock
from app.core.pilot import (
    BACKTEST_MONTHS,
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
    PlannerStation,
    RegistrationPoint,
    SiteRecommendation,
    StationCharger,
)
from app.services.forecasting import backtest_2025, forecast

_SITE_SIGNALS = text("""
    WITH nearest_cell AS (
        SELECT s.id AS station_id, candidate.h3_index
        FROM stations s
        CROSS JOIN LATERAL (
            SELECT c.h3_index FROM cells c
            WHERE ST_DWithin(s.location::geography, c.centroid::geography, 3000)
            ORDER BY ST_Distance(s.location::geography, c.centroid::geography), c.h3_index
            LIMIT 1
        ) candidate
        WHERE s.is_active
    ), capacity AS (
        SELECT n.h3_index, count(*) AS dc_count,
               count(*) FILTER (WHERE ch.power_kw >= 50) AS fast_count
        FROM nearest_cell n JOIN chargers ch ON ch.station_id = n.station_id
        WHERE ch.charger_type = 'DC'
        GROUP BY n.h3_index
    ), unmet AS (
        SELECT n.h3_index, count(*) AS requests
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
        WHERE ch.charger_type = 'DC' AND s.started_at < :now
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
           coalesce(capacity.dc_count, 0) AS dc_count, coalesce(unmet.requests, 0) AS requests,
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
    sample = EvRegistration.rto_code == SAMPLE_RTO
    records = db.execute(
        select(
            EvRegistration.district,
            EvRegistration.vehicle_class,
            sample.label("sample"),
            EvRegistration.month,
            func.sum(EvRegistration.count),
        )
        .where(
            EvRegistration.state == REGISTRATION_STATE,
            EvRegistration.district == REGISTRATION_DISTRICT,
            EvRegistration.rto_code.in_((*REGISTRATION_RTOS, SAMPLE_RTO)),
            EvRegistration.vehicle_class != "other",
        )
        .group_by(
            EvRegistration.district, EvRegistration.vehicle_class, sample, EvRegistration.month
        )
        .having(
            or_(
                sample, func.count(func.distinct(EvRegistration.rto_code)) == len(REGISTRATION_RTOS)
            )
        )
        .order_by(EvRegistration.district, EvRegistration.vehicle_class, EvRegistration.month)
    )
    histories: dict[tuple[str, VehicleClass], dict[bool, dict[date, int]]] = defaultdict(dict)
    for district, vehicle, is_sample, month, count in records:
        histories[district, vehicle].setdefault(is_sample, {})[month] = count

    results = []
    for (district, vehicle), inputs in histories.items():
        is_sample = not BACKTEST_MONTHS.issubset(inputs.get(False, {}))
        if is_sample not in inputs:
            continue
        history = inputs[is_sample]
        validation = backtest_2025(history)
        results.append(
            ForecastSeries(
                district=district,
                vehicle_class=vehicle,
                sample=is_sample,
                history=[
                    RegistrationPoint(month=month, count=count) for month, count in history.items()
                ],
                forecast=[ForecastPoint(**asdict(point)) for point in forecast(history)],
                backtest_mae=validation[0] if validation else None,
                seasonal_naive_mae=validation[1] if validation else None,
            )
        )
    return results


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
    return round(
        min(20, max(0, growth * 40))
        + 20 / (1 + fast_chargers)
        + 15 * min(1, max(0, traffic))
        + 10 * min(1, max(0, access))
        + min(20, unmet * 9)
        + 10 * utilisation
        + min(5, max(0, wait_minutes) / 3),
        1,
    )


def recommendations(db: Session) -> list[SiteRecommendation]:
    growth = {}
    for series in registration_series(db):
        if series.vehicle_class == VehicleClass.FOUR_W and series.forecast:
            current = sum(point.count for point in series.history[-12:])
            if current:
                forecast_growth = sum(p.predicted for p in series.forecast[:12]) / current - 1
                growth[series.district] = (forecast_growth, "sample" if series.sample else "vahan")

    now = clock.now()
    lookback = timedelta(days=7)
    rows = db.execute(_SITE_SIGNALS, {"now": now, "since": now - lookback}).mappings()
    results = []
    for row in rows:
        index = row["h3_index"]
        district_growth, source = growth.get(row["district"], (None, "unavailable"))
        utilisation = min(
            1, float(row["used_seconds"]) / (lookback.total_seconds() * max(1, row["dc_count"]))
        )
        delay = float(row["start_delay"]) if row["start_delay"] is not None else None
        walk_in_wait = float(row["walk_in_wait"]) if row["walk_in_wait"] is not None else None
        score = site_score(
            district_growth or 0,
            row["fast_count"],
            row["traffic_index"] or 0,
            row["access_index"] or 0,
            unmet=row["requests"],
            utilisation=utilisation,
            wait_minutes=walk_in_wait if walk_in_wait is not None else delay or 0,
        )
        results.append(
            SiteRecommendation(
                h3_index=index,
                label=row["label"] or index,
                district=row["district"],
                lat=row["lat"],
                lng=row["lng"],
                boundary=list(h3.cell_to_boundary(index)) if h3.is_valid_cell(index) else [],
                score=score,
                projected_4w_growth_pct=round(district_growth * 100, 1)
                if district_growth is not None
                else None,
                nearby_fast_chargers=row["fast_count"],
                unmet_7d=row["requests"],
                utilisation_7d_pct=round(utilisation * 100, 1),
                mean_booking_start_delay_minutes=round(delay, 1) if delay is not None else None,
                mean_walk_in_wait_minutes=round(walk_in_wait, 1)
                if walk_in_wait is not None
                else None,
                measured_walk_ins_7d=row["measured_walk_ins"],
                registration_source=source,
                charger_count=2 if row["requests"] >= 2 else 1,
                power_kw=60,
                # Illustrative capex of INR 1.2m, INR 7/kWh margin and 90–180 kWh/day per bay.
                payback_years_low=round(1_200_000 / (7 * 180 * 365), 1),
                payback_years_high=round(1_200_000 / (7 * 90 * 365), 1),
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
    return [
        PlannerStation(
            id=s.id,
            name=s.name,
            lat=lat,
            lng=lng,
            chargers=[
                StationCharger(connector=c.connector, power_kw=c.power_kw) for c in s.chargers
            ],
        )
        for s, lat, lng in rows
    ]
