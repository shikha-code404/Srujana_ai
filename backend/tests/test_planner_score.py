"""Score drivers. No database needed."""

from app.services.planner import score_parts, site_score


def test_parts_add_up_to_the_score_and_the_maxima_to_100():
    inputs = (0.3, 1, 0.8, 0.6)
    signals = {"unmet": 2, "utilisation": 0.4, "wait_minutes": 10}
    parts = score_parts(*inputs, **signals)
    assert round(sum(p.points for p in parts), 1) == site_score(*inputs, **signals)
    assert sum(p.max_points for p in parts) == 100
    assert {p.key for p in parts if p.sample_input} == {"traffic", "access"}


def test_nothing_to_measure_is_marked_unavailable_and_zero_is_not():
    parts = {
        p.key: p
        for p in score_parts(None, 0, None, 0.5, unmet=0, utilisation=None, wait_minutes=None)
    }
    assert not parts["growth"].available and parts["growth"].points == 0
    assert not parts["utilisation"].available
    assert parts["unmet"].available and parts["unmet"].points == 0
    assert parts["charger_gap"].points == 20
