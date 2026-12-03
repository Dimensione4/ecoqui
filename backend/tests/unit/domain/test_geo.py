import pytest

from ecoqui.domain.geo.point import GeoPoint, validate_accuracy_m
from ecoqui.domain.shared.errors import DomainValidationError


def test_valid_point_is_created():
    p = GeoPoint(lat=45.5126, lon=9.6366)  # Bariano (BG)
    assert p.lat == 45.5126
    assert p.lon == 9.6366


@pytest.mark.parametrize(("lat", "lon"), [(91, 0), (-91, 0), (0, 181), (0, -181)])
def test_out_of_range_coordinates_are_rejected(lat, lon):
    with pytest.raises(DomainValidationError):
        GeoPoint(lat=lat, lon=lon)


def test_nan_is_rejected():
    with pytest.raises(DomainValidationError):
        GeoPoint(lat=float("nan"), lon=9.0)


def test_distance_between_bariano_and_romano_is_about_9km():
    bariano = GeoPoint(45.5126, 9.6366)
    romano = GeoPoint(45.5196, 9.7553)
    assert 9_000 < bariano.distance_m(romano) < 9_500


def test_public_position_is_precise_to_about_one_metre():
    p = GeoPoint(45.5126344, 9.6366127)
    public = p.coarsened()
    assert public == GeoPoint(45.51263, 9.63661)
    assert p.distance_m(public) < 1.0


def test_coarsening_decimals_are_configurable():
    p = GeoPoint(45.512634, 9.636612)
    assert p.coarsened(decimals=3) == GeoPoint(45.513, 9.637)
    assert p.distance_m(p.coarsened(decimals=3)) < 120


@pytest.mark.parametrize(
    ("raw", "expected"), [(None, None), (12.34, 12.3), (0.1, 0.1), (5000, 5000.0), (3.96, 4.0)]
)
def test_accuracy_is_rounded_to_a_tenth_of_a_metre(raw, expected):
    assert validate_accuracy_m(raw) == expected


@pytest.mark.parametrize("raw", [0, -1, 5000.1, float("nan"), float("inf"), 0.04])
def test_invalid_accuracy_is_rejected(raw):
    with pytest.raises(DomainValidationError) as error:
        validate_accuracy_m(raw)
    assert error.value.code == "geo.accuracy"
