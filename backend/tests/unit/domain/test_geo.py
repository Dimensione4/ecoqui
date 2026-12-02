import pytest

from ecoqui.domain.geo.point import GeoPoint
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


def test_public_position_is_coarsened_to_protect_privacy():
    p = GeoPoint(45.512634, 9.636612)
    public = p.coarsened(decimals=3)
    assert public == GeoPoint(45.513, 9.637)
    assert p.distance_m(public) < 120
