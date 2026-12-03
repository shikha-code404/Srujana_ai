"""Seasonal baseline for monthly registrations in a district and vehicle class."""

from dataclasses import dataclass
from datetime import date
from statistics import median


@dataclass(frozen=True)
class Estimate:
    month: date
    predicted: int
    lower: int
    upper: int


def forecast(history: dict[date, int], months: int = 24) -> list[Estimate]:
    if not history:
        return []
    last = max(history)
    recent = [
        date(last.year + (last.month - offset - 1) // 12, (last.month - offset - 1) % 12 + 1, 1)
        for offset in range(12)
    ]
    if not set(recent).issubset(history):
        return []
    changes = [
        count - history[date(month.year - 1, month.month, 1)]
        for month, count in history.items()
        if month.year > 1 and date(month.year - 1, month.month, 1) in history
    ]
    if len(changes) < 12:
        return []
    trend = median(changes)
    errors = sorted(abs(change - trend) for change in changes)
    spread = max(1, errors[(len(errors) - 1) * 9 // 10])

    estimates = []
    for offset in range(1, months + 1):
        year_offset, month_index = divmod(last.month + offset - 1, 12)
        month = date(last.year + year_offset, month_index + 1, 1)
        years_ahead = (offset - 1) // 12 + 1
        prior = history[recent[(last.month - month.month) % 12]]
        center = prior + years_ahead * trend
        width = years_ahead * spread
        estimates.append(
            Estimate(
                month,
                max(0, round(center)),
                max(0, round(center - width)),
                max(0, round(center + width)),
            )
        )
    return estimates


def backtest_2025(history: dict[date, int]) -> tuple[float, float] | None:
    train = {month: count for month, count in history.items() if month.year <= 2024}
    actual = {month: count for month, count in history.items() if month.year == 2025}
    if len(actual) != 12 or max(train, default=None) != date(2024, 12, 1):
        return None
    estimates = forecast(train, 12)
    if not estimates:
        return None
    forecast_mae = sum(abs(actual[p.month] - p.predicted) for p in estimates) / 12
    naive_mae = (
        sum(abs(actual[p.month] - train[p.month.replace(year=2024)]) for p in estimates) / 12
    )
    return round(forecast_mae, 1), round(naive_mae, 1)
