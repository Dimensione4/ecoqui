"""Centri vicini: unione senza doppioni, distanze, ordine, limite e "aperto adesso"."""

import asyncio
from datetime import UTC, date, datetime

import pytest

from ecoqui.application.fakes import (
    FixedClock,
    FixedMunicipalityLocator,
    InMemoryCentreSource,
)
from ecoqui.application.use_cases.centres import (
    DEFAULT_RADIUS_M,
    MAX_CENTRES,
    CollectionCentreService,
    CompositeCentreSource,
    clamp_radius_m,
    merge_centres,
)
from ecoqui.domain.disposal.centres import CollectionCentre, Municipality, parse_opening_hours
from ecoqui.domain.geo.point import GeoPoint

HERE = GeoPoint(45.5126, 9.6366)  # Bariano
BARIANO_HOURS = "Mo,We 14:00-17:00; Sa 09:00-12:00,14:00-17:00"
# Lunedì 7 dicembre 2026, 14:30 a Roma (13:30 UTC): l'isola di Bariano è aperta.
OPEN_MOMENT = datetime(2026, 12, 7, 13, 30, tzinfo=UTC)


def run(coro):
    return asyncio.run(coro)


def make_centre(
    centre_id: str, *, lat: float = 45.5126, lon: float = 9.6366, hours: str | None = None, **kw
) -> CollectionCentre:
    data = {
        "id": centre_id,
        "name": f"Centro {centre_id}",
        "municipality_code": None,
        "municipality_name": None,
        "address": None,
        "location": GeoPoint(lat, lon),
        "opening_hours": parse_opening_hours(hours),
        "opening_hours_raw": hours,
        "source_name": "Test",
        "source_url": None,
        "verified_on": date(2026, 12, 3),
    }
    data.update(kw)
    return CollectionCentre(**data)


def north(metres: float) -> float:
    """Latitudine a `metres` metri a nord di HERE (1 grado ~ 111,2 km)."""
    return HERE.lat + metres / 111_195


def make_service(*sources, locator=None, now=OPEN_MOMENT) -> CollectionCentreService:
    return CollectionCentreService(
        source=CompositeCentreSource(list(sources)),
        locator=locator or FixedMunicipalityLocator(),
        clock=FixedClock(now),
    )


# ── merge ──────────────────────────────────────────────────────────────────
def test_merge_drops_a_centre_within_150_metres_keeping_the_first_group():
    curated = make_centre("registro", lat=north(0))
    duplicate = make_centre("osm-dup", lat=north(100))
    elsewhere = make_centre("osm-lontano", lat=north(400))

    merged = merge_centres([[curated], [duplicate, elsewhere]])

    assert [c.id for c in merged] == ["registro", "osm-lontano"]


def test_merge_keeps_a_centre_just_beyond_150_metres():
    merged = merge_centres([[make_centre("a")], [make_centre("b", lat=north(160))]])
    assert [c.id for c in merged] == ["a", "b"]


def test_merge_also_dedupes_inside_the_same_group_and_handles_empty_input():
    merged = merge_centres([[make_centre("a"), make_centre("b", lat=north(10))]])
    assert [c.id for c in merged] == ["a"]
    assert merge_centres([]) == []
    assert merge_centres([[], []]) == []


# ── raggio ─────────────────────────────────────────────────────────────────
@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (1, 1_000),
        (999, 1_000),
        (5_000, 5_000),
        (50_000, 50_000),
        (80_000, 50_000),
        (float("inf"), 50_000),
    ],
)
def test_radius_is_clamped_between_one_and_fifty_kilometres(raw, expected):
    assert clamp_radius_m(raw) == expected


# ── composito ──────────────────────────────────────────────────────────────
def test_composite_survives_a_failing_source():
    broken = InMemoryCentreSource(fail=True)
    working = InMemoryCentreSource([make_centre("ok")])

    found = run(CompositeCentreSource([broken, working]).near(HERE, 5_000))

    assert [c.id for c in found] == ["ok"]


# ── servizio ───────────────────────────────────────────────────────────────
def test_nearby_sorts_by_distance_and_reports_rounded_metres():
    far = make_centre("far", lat=north(3_000))
    near = make_centre("near", lat=north(500))
    mid = make_centre("mid", lat=north(1_200))

    result = run(make_service(InMemoryCentreSource([far, near, mid])).nearby(HERE, 10_000))

    assert [v.centre.id for v in result.centres] == ["near", "mid", "far"]
    assert [v.distance_m for v in result.centres] == [500, 1_200, 3_000]
    assert all(isinstance(v.distance_m, int) for v in result.centres)


def test_nearby_returns_at_most_ten_centres():
    centres = [make_centre(f"c{i:02d}", lat=north(200 * (i + 1))) for i in range(15)]

    result = run(make_service(InMemoryCentreSource(centres)).nearby(HERE, 50_000))

    assert len(result.centres) == MAX_CENTRES == 10
    assert result.centres[0].centre.id == "c00"
    assert result.centres[-1].centre.id == "c09"


def test_nearby_filters_beyond_the_radius_and_clamps_a_tiny_radius_to_one_kilometre():
    inside = make_centre("in", lat=north(800))
    outside = make_centre("out", lat=north(1_500))
    service = make_service(InMemoryCentreSource([inside, outside]))

    assert [v.centre.id for v in run(service.nearby(HERE, 10)).centres] == ["in"]  # 10 -> 1000
    assert [v.centre.id for v in run(service.nearby(HERE, 2_000)).centres] == ["in", "out"]


def test_nearby_default_radius_is_fifteen_kilometres():
    assert DEFAULT_RADIUS_M == 15_000
    centre = make_centre("c", lat=north(14_000))
    assert len(run(make_service(InMemoryCentreSource([centre])).nearby(HERE)).centres) == 1


def test_open_now_is_computed_with_the_clock_in_rome_time():
    isola = make_centre("isola", hours=BARIANO_HOURS)
    no_hours = make_centre("senza-orari", lat=north(300))

    open_result = run(make_service(InMemoryCentreSource([isola, no_hours])).nearby(HERE))
    assert {v.centre.id: v.open_now for v in open_result.centres} == {
        "isola": True,
        "senza-orari": False,
    }

    # 16:30 UTC = 17:30 a Roma: chiuso.
    late = datetime(2026, 12, 7, 16, 30, tzinfo=UTC)
    closed_result = run(make_service(InMemoryCentreSource([isola]), now=late).nearby(HERE))
    assert closed_result.centres[0].open_now is False


def test_nearby_includes_the_municipality_and_tolerates_none():
    service = make_service(InMemoryCentreSource([]))
    assert run(service.nearby(HERE)).municipality == Municipality("016018", "Bariano")

    nowhere = make_service(
        InMemoryCentreSource([]), locator=FixedMunicipalityLocator(municipality=None)
    )
    result = run(nowhere.nearby(HERE))
    assert result.municipality is None
    assert result.centres == ()


def test_registry_entry_wins_over_a_nearby_osm_duplicate():
    registry = InMemoryCentreSource([make_centre("bariano-isola-ecologica", hours=BARIANO_HOURS)])
    osm = InMemoryCentreSource([make_centre("osm-node-1", lat=north(60))])

    result = run(make_service(registry, osm).nearby(HERE))

    assert [v.centre.id for v in result.centres] == ["bariano-isola-ecologica"]
