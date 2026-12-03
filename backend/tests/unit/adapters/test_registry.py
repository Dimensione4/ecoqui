import asyncio
import json
from datetime import date, time
from importlib import resources

from ecoqui.adapters.outbound.disposal.registry import (
    REGISTRY_FILE,
    REGISTRY_PACKAGE,
    RegistryCentreSource,
    load_registry,
)
from ecoqui.domain.disposal.centres import parse_opening_hours
from ecoqui.domain.geo.point import GeoPoint

BARIANO_HOURS = "Mo,We 14:00-17:00; Sa 09:00-12:00,14:00-17:00"


def run(coro):
    return asyncio.run(coro)


def test_registry_has_exactly_the_verified_bariano_entry():
    centres = load_registry()

    assert [c.id for c in centres] == ["bariano-isola-ecologica"]
    c = centres[0]
    assert c.name == "Isola ecologica di Bariano"
    assert (c.municipality_code, c.municipality_name) == ("016018", "Bariano")
    assert c.address == "Via IV Novembre, Bariano (BG)"
    assert c.location == GeoPoint(lat=45.50613, lon=9.70098)
    assert c.source_name == "Comune di Bariano"
    assert c.source_url == (
        "https://www.comune.bariano.bg.it/amministrazione/uffici/servizio-ecologia-isola-ecologica"
    )
    assert c.verified_on == date(2026, 12, 3)


def test_registry_hours_are_monday_wednesday_and_saturday_only():
    c = load_registry()[0]

    assert c.opening_hours_raw == BARIANO_HOURS
    assert [(i.weekday, i.opens, i.closes) for i in c.opening_hours] == [
        (1, time(14), time(17)),
        (3, time(14), time(17)),
        (6, time(9), time(12)),
        (6, time(14), time(17)),
    ]
    # Lo stesso orario letto con il parser OSM: il JSON e la stringa originale concordano.
    assert parse_opening_hours(c.opening_hours_raw) == c.opening_hours


def test_registry_file_ships_inside_the_package_as_valid_json():
    data = json.loads(resources.files(REGISTRY_PACKAGE).joinpath(REGISTRY_FILE).read_text("utf-8"))
    assert data["version"] == 1
    assert len(data["centres"]) == 1


def test_source_filters_by_radius():
    source = RegistryCentreSource()
    isola = GeoPoint(45.50613, 9.70098)

    assert [c.id for c in run(source.near(isola, 100))] == ["bariano-isola-ecologica"]
    assert run(source.near(GeoPoint(45.5126, 9.6366), 1_000)) == []  # ~5 km
    assert len(run(source.near(GeoPoint(45.5126, 9.6366), 15_000))) == 1
