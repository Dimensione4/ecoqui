import asyncio

import pytest

from ecoqui.adapters.outbound.municipality import (
    BARIANO,
    BoundingBoxMunicipalityResolver,
    MunicipalityArea,
)
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.shared.errors import DomainValidationError


def resolve(resolver, lat, lon):
    return asyncio.run(resolver.resolve(GeoPoint(lat, lon)))


def test_default_covers_bariano_centre_and_nothing_far_away():
    resolver = BoundingBoxMunicipalityResolver()
    assert resolve(resolver, 45.5170, 9.7000) == "016018"  # centro di Bariano
    assert resolve(resolver, 45.4642, 9.1900) is None  # Milano
    assert resolve(resolver, 0.0, 0.0) is None


def test_box_edges_are_inclusive_and_outside_is_none():
    resolver = BoundingBoxMunicipalityResolver([BARIANO])
    assert resolve(resolver, BARIANO.min_lat, BARIANO.min_lon) == "016018"
    assert resolve(resolver, BARIANO.max_lat, BARIANO.max_lon) == "016018"
    assert resolve(resolver, BARIANO.max_lat + 0.0001, BARIANO.min_lon) is None
    assert resolve(resolver, BARIANO.min_lat, BARIANO.min_lon - 0.0001) is None


def test_multiple_areas_and_smallest_wins_on_overlap():
    big = MunicipalityArea("016100", "Grande", 45.0, 9.0, 46.0, 10.0)
    small = MunicipalityArea("016200", "Piccolo", 45.4, 9.5, 45.6, 9.7)
    resolver = BoundingBoxMunicipalityResolver([big, small])

    assert resolve(resolver, 45.5, 9.6) == "016200"  # dentro entrambi: il più specifico
    assert resolve(resolver, 45.1, 9.1) == "016100"
    assert resolve(resolver, 47.0, 9.1) is None


def test_empty_configuration_resolves_nothing():
    assert resolve(BoundingBoxMunicipalityResolver([]), 45.5126, 9.6366) is None


@pytest.mark.parametrize(
    "args",
    [
        ("16018", "X", 1, 1, 2, 2),  # codice non di 6 cifre
        ("016018", "X", 2, 1, 1, 2),  # lat invertite
        ("016018", "X", 1, 2, 2, 1),  # lon invertite
        ("016018", "X", 1, 1, 95, 2),  # fuori intervallo
    ],
)
def test_invalid_areas_are_rejected(args):
    with pytest.raises(DomainValidationError):
        MunicipalityArea(*args)
