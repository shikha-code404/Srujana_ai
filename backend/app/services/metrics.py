"""Operator dashboard figures, as plain calculations over time intervals."""

from dataclasses import dataclass
from datetime import datetime, timedelta

EXPANSION_UNMET = 3
EXPANSION_UNMET_WHEN_FULL = 2


@dataclass(frozen=True)
class Interval:
    charger_id: int
    start: datetime
    end: datetime
    revenue: float = 0.0


def _overlap(a_start: datetime, a_end: datetime, b_start: datetime, b_end: datetime) -> timedelta:
    return max(min(a_end, b_end) - max(a_start, b_start), timedelta())


def utilisation_pct(
    sessions: list[Interval], chargers: int, start: datetime, end: datetime
) -> float:
    """Share of charger time spent in sessions between `start` and `end`."""
    if chargers == 0 or end <= start:
        return 0.0
    busy = sum((_overlap(s.start, s.end, start, end) for s in sessions), timedelta())
    return round(min(busy / ((end - start) * chargers), 1.0) * 100, 1)


def revenue_between(sessions: list[Interval], start: datetime, end: datetime) -> float:
    """Each session's revenue, spread evenly over its duration."""
    total = 0.0
    for s in sessions:
        if s.end > s.start:
            total += s.revenue * (_overlap(s.start, s.end, start, end) / (s.end - s.start))
        elif start <= s.start < end:
            total += s.revenue
    return round(total, 2)


def peak_half_hour(
    occupied: list[Interval], chargers: int, day_start: datetime
) -> tuple[float, datetime | None]:
    """Highest share of chargers booked or in use in any half hour of the day."""
    best, best_at = 0.0, None
    for index in range(48):
        start = day_start + timedelta(minutes=30 * index)
        end = start + timedelta(minutes=30)
        busy = {i.charger_id for i in occupied if _overlap(i.start, i.end, start, end)}
        share = len(busy) / chargers * 100 if chargers else 0.0
        if share > best:
            best, best_at = share, start
    return round(best, 1), best_at


def expansion_reason(unmet_7d: int, peak_pct: float) -> str | None:
    if unmet_7d >= EXPANSION_UNMET:
        return f"{unmet_7d} unmet requests in the last 7 days"
    if peak_pct >= 100 and unmet_7d >= EXPANSION_UNMET_WHEN_FULL:
        return f"full at today's peak, with {unmet_7d} unmet requests in the last 7 days"
    return None
