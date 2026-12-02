from datetime import UTC, datetime, timedelta

from ecoqui.domain.reports.waste import Volume, WasteCategory
from ecoqui.domain.scoring.priority import PriorityInput, priority_score

NOW = datetime(2026, 12, 2, tzinfo=UTC)


def _input(**kw) -> PriorityInput:
    base = {
        "category": WasteCategory.PLASTIC,
        "volume": Volume.SMALL,
        "confirmations": 0,
        "near_water_m": None,
        "near_school_m": None,
        "submitted_at": NOW,
    }
    base.update(kw)
    return PriorityInput(**base)


def test_score_is_bounded_between_0_and_100():
    worst = _input(
        category=WasteCategory.HAZARDOUS,
        volume=Volume.VERY_LARGE,
        confirmations=50,
        near_water_m=5,
        near_school_m=5,
        submitted_at=NOW - timedelta(days=365),
    )
    assert 0 <= priority_score(_input(), now=NOW) <= 100
    assert priority_score(worst, now=NOW) == 100


def test_hazardous_outranks_plastic():
    plastic = priority_score(_input(), now=NOW)
    hazardous = priority_score(_input(category=WasteCategory.HAZARDOUS), now=NOW)
    assert hazardous > plastic


def test_bigger_volume_increases_priority():
    small = priority_score(_input(volume=Volume.SMALL), now=NOW)
    large = priority_score(_input(volume=Volume.LARGE), now=NOW)
    assert large > small


def test_proximity_to_water_or_schools_increases_priority():
    far = priority_score(_input(), now=NOW)
    near_water = priority_score(_input(near_water_m=30), now=NOW)
    near_school = priority_score(_input(near_school_m=100), now=NOW)
    assert near_water > far
    assert near_school > far


def test_older_reports_slowly_climb():
    fresh = priority_score(_input(), now=NOW)
    old = priority_score(_input(submitted_at=NOW - timedelta(days=30)), now=NOW)
    assert old > fresh
