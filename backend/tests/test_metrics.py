from datetime import timedelta

from helpers import at

from app.services import metrics

DAY = at(0, 0)


def _interval(charger, start, end, revenue=0.0):
    return metrics.Interval(charger, start, end, revenue)


def test_utilisation_counts_only_time_inside_the_window():
    sessions = [_interval(1, at(9, 0), at(11, 0))]

    assert metrics.utilisation_pct(sessions, 2, at(10, 0), at(12, 0)) == 25.0
    assert metrics.utilisation_pct(sessions, 2, at(12, 0), at(12, 0)) == 0.0
    assert metrics.utilisation_pct([], 0, at(0, 0), at(12, 0)) == 0.0


def test_revenue_is_spread_over_the_session():
    sessions = [_interval(1, at(9, 30), at(10, 30), 100.0)]

    assert metrics.revenue_between(sessions, at(9, 0), at(10, 0)) == 50.0
    assert metrics.revenue_between(sessions, at(10, 0), at(11, 0)) == 50.0


def test_peak_half_hour():
    occupied = [_interval(1, at(15, 30), at(16, 0)), _interval(2, at(15, 45), at(16, 15))]

    assert metrics.peak_half_hour(occupied, 2, DAY) == (100.0, DAY + timedelta(hours=15.5))
    assert metrics.peak_half_hour([], 2, DAY) == (0.0, None)


def test_expansion_rule():
    assert metrics.expansion_reason(3, 0) is not None
    assert metrics.expansion_reason(2, 100) is not None
    assert metrics.expansion_reason(2, 50) is None
    assert metrics.expansion_reason(1, 100) is None
