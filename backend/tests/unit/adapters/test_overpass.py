"""Adapter Overpass: nessuna rete vera, solo `httpx.MockTransport`."""

import asyncio
import json
import logging
from urllib.parse import parse_qs

import httpx
import pytest

from ecoqui.adapters.outbound.disposal.cache import TtlCache
from ecoqui.adapters.outbound.disposal.overpass import (
    DEFAULT_CENTRE_NAME,
    USER_AGENT,
    OverpassCentreSource,
    OverpassClient,
    OverpassMunicipalityLocator,
    build_http_client,
    parse_centre,
    parse_municipality,
)
from ecoqui.domain.disposal.centres import Municipality
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.shared.errors import DomainValidationError

URL = "https://overpass.example/api/interpreter"
HERE = GeoPoint(45.5126, 9.6366)

NODE = {
    "type": "node",
    "id": 123,
    "lat": 45.5130,
    "lon": 9.6370,
    "tags": {
        "amenity": "recycling",
        "recycling_type": "centre",
        "name": "Ecocentro di Prova",
        "addr:street": "Via Roma",
        "addr:housenumber": "12",
        "addr:city": "Bariano",
        "opening_hours": "Mo,We 14:00-17:00; Sa 09:00-12:00,14:00-17:00",
    },
}
WAY = {
    "type": "way",
    "id": 456,
    "center": {"lat": 45.5200, "lon": 9.6400},
    "tags": {"amenity": "recycling", "recycling_type": "centre", "opening_hours": "24/7"},
}


def run(coro):
    return asyncio.run(coro)


class Recorder:
    """Risponde con `payload` (o con un errore) e ricorda le richieste ricevute."""

    def __init__(self, payload=None, *, status=200, error: Exception | None = None, body=None):
        self.requests: list[httpx.Request] = []
        self._payload, self._status, self._error, self._body = payload, status, error, body

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self._error is not None:
            raise self._error
        if self._body is not None:
            return httpx.Response(self._status, content=self._body)
        return httpx.Response(self._status, json=self._payload)

    @property
    def queries(self) -> list[str]:
        return [parse_qs(r.content.decode())["data"][0] for r in self.requests]


def client_for(recorder: Recorder) -> OverpassClient:
    http = httpx.AsyncClient(transport=httpx.MockTransport(recorder))
    return OverpassClient(http, URL)


# ── parsing ────────────────────────────────────────────────────────────────
def test_parse_centre_from_a_node_with_full_tags():
    c = parse_centre(NODE)

    assert c.id == "osm-node-123"
    assert c.name == "Ecocentro di Prova"
    assert c.address == "Via Roma 12, Bariano"
    assert c.municipality_name == "Bariano"
    assert c.municipality_code is None
    assert c.location == GeoPoint(45.5130, 9.6370)
    assert c.opening_hours_raw == "Mo,We 14:00-17:00; Sa 09:00-12:00,14:00-17:00"
    assert [(i.weekday, i.opens.hour) for i in c.opening_hours] == [
        (1, 14),
        (3, 14),
        (6, 9),
        (6, 14),
    ]
    assert c.source_name == "OpenStreetMap"
    assert c.source_url == "https://www.openstreetmap.org/node/123"
    assert c.verified_on is None


def test_parse_centre_from_a_way_uses_center_and_keeps_unparsable_hours_raw():
    c = parse_centre(WAY)

    assert c.id == "osm-way-456"
    assert c.name == DEFAULT_CENTRE_NAME == "Centro di raccolta"
    assert c.address is None
    assert c.location == GeoPoint(45.52, 9.64)
    assert c.opening_hours == ()
    assert c.opening_hours_raw == "24/7"
    assert c.source_url == "https://www.openstreetmap.org/way/456"


def test_parse_centre_address_variants():
    def with_tags(**tags):
        return parse_centre({"type": "node", "id": 1, "lat": 45.0, "lon": 9.0, "tags": tags})

    assert with_tags(**{"addr:street": "Via Po"}).address == "Via Po"
    assert with_tags(**{"addr:street": "Via Po", "addr:housenumber": "3"}).address == "Via Po 3"
    assert with_tags(**{"addr:city": "Bariano"}).address is None
    assert with_tags(name="   ").name == DEFAULT_CENTRE_NAME


@pytest.mark.parametrize(
    "element",
    [
        {"type": "node", "id": 1},  # senza posizione
        {"type": "node", "id": 1, "lat": "45", "lon": 9.0},
        {"type": "node", "id": 1, "lat": 95.0, "lon": 9.0},
        {"type": "node", "id": 1, "lat": True, "lon": 9.0},
        {"type": "way", "id": 1, "center": {"lat": 45.0}},
        {"type": "area", "id": 1, "lat": 45.0, "lon": 9.0},
        {"type": "node", "id": "x", "lat": 45.0, "lon": 9.0},
        {"id": 1, "lat": 45.0, "lon": 9.0},
    ],
)
def test_parse_centre_rejects_malformed_elements(element):
    with pytest.raises((KeyError, TypeError, DomainValidationError)):
        parse_centre(element)


# ── client e centri ────────────────────────────────────────────────────────
def test_source_sends_one_query_and_maps_the_results():
    recorder = Recorder({"elements": [NODE, WAY]})
    source = OverpassCentreSource(client_for(recorder))

    found = run(source.near(HERE, 15_000))

    assert [c.id for c in found] == ["osm-node-123", "osm-way-456"]
    assert len(recorder.requests) == 1
    request = recorder.requests[0]
    assert request.method == "POST"
    assert str(request.url) == URL
    query = recorder.queries[0]
    assert '"amenity"="recycling"' in query
    assert '"recycling_type"="centre"' in query
    assert "out center tags;" in query
    assert "(around:15150,45.513,9.637)" in query  # raggio + margine, centro arrotondato


def test_source_never_sends_the_exact_position():
    recorder = Recorder({"elements": []})
    run(OverpassCentreSource(client_for(recorder)).near(GeoPoint(45.512634, 9.636612), 5_000))
    assert "45.512634" not in recorder.queries[0]
    assert "9.636612" not in recorder.queries[0]


def test_source_filters_results_by_the_real_distance():
    recorder = Recorder({"elements": [NODE, WAY]})  # WAY è a ~900 m da HERE
    found = run(OverpassCentreSource(client_for(recorder)).near(HERE, 500))
    assert [c.id for c in found] == ["osm-node-123"]


def test_source_skips_malformed_elements_but_keeps_the_good_ones():
    recorder = Recorder({"elements": [{"type": "node", "id": 9}, "boh", NODE]})
    found = run(OverpassCentreSource(client_for(recorder)).near(HERE, 5_000))
    assert [c.id for c in found] == ["osm-node-123"]


def test_source_caches_by_rounded_point_and_radius():
    recorder = Recorder({"elements": [NODE]})
    source = OverpassCentreSource(client_for(recorder))

    run(source.near(GeoPoint(45.51260, 9.63660), 15_000))
    run(source.near(GeoPoint(45.51263, 9.63662), 15_000))  # stessa cella da ~100 m
    assert len(recorder.requests) == 1

    run(source.near(GeoPoint(45.51260, 9.63660), 20_000))  # raggio diverso
    run(source.near(GeoPoint(45.5300, 9.6366), 15_000))  # punto diverso
    assert len(recorder.requests) == 3


def test_source_caches_empty_results_too():
    recorder = Recorder({"elements": []})
    source = OverpassCentreSource(client_for(recorder))
    run(source.near(HERE, 5_000))
    run(source.near(HERE, 5_000))
    assert len(recorder.requests) == 1


@pytest.mark.parametrize(
    "recorder",
    [
        Recorder(status=500, payload={}),
        Recorder(status=429, payload={}),
        Recorder(error=httpx.ConnectTimeout("lento")),
        Recorder(error=httpx.ConnectError("giù")),
        Recorder(body=b"<html>non json</html>"),
        Recorder(payload={"nessun": "elements"}),
        Recorder(payload={"elements": "boh"}),
        Recorder(payload=["lista"]),
    ],
)
def test_source_degrades_to_an_empty_list_on_any_failure_and_logs_a_warning(recorder, caplog):
    source = OverpassCentreSource(client_for(recorder))

    with caplog.at_level(logging.WARNING):
        assert run(source.near(HERE, 5_000)) == []

    assert any(r.levelno == logging.WARNING for r in caplog.records)


def test_failures_are_not_cached():
    broken = Recorder(status=503, payload={})
    source = OverpassCentreSource(client_for(broken))
    run(source.near(HERE, 5_000))
    run(source.near(HERE, 5_000))
    assert len(broken.requests) == 2


def test_cache_can_be_injected_and_expires():
    now = [0.0]
    cache = TtlCache(ttl_s=12 * 3600, clock=lambda: now[0])
    recorder = Recorder({"elements": [NODE]})
    source = OverpassCentreSource(client_for(recorder), cache=cache)

    run(source.near(HERE, 5_000))
    now[0] = 12 * 3600 - 1
    run(source.near(HERE, 5_000))
    assert len(recorder.requests) == 1
    now[0] = 12 * 3600
    run(source.near(HERE, 5_000))
    assert len(recorder.requests) == 2


def test_http_client_declares_user_agent_and_timeout():
    http = build_http_client(7.5)
    try:
        assert (
            http.headers["User-Agent"]
            == USER_AGENT
            == "Ecoqui/1.0 (+https://ecoqui.dimensione4.it)"
        )
        assert http.timeout.read == 7.5
    finally:
        run(http.aclose())


def test_requests_carry_the_user_agent():
    recorder = Recorder({"elements": []})
    http = httpx.AsyncClient(
        transport=httpx.MockTransport(recorder), headers={"User-Agent": USER_AGENT}
    )
    run(OverpassCentreSource(OverpassClient(http, URL)).near(HERE, 5_000))
    assert recorder.requests[0].headers["User-Agent"] == USER_AGENT


# ── Comune ─────────────────────────────────────────────────────────────────
BARIANO_AREA = {
    "type": "area",
    "id": 3600000001,
    "tags": {
        "name": "Bariano",
        "ref:ISTAT": "016018",
        "admin_level": "8",
        "boundary": "administrative",
    },
}


def test_locator_returns_name_and_istat_code():
    recorder = Recorder({"elements": [BARIANO_AREA]})
    locator = OverpassMunicipalityLocator(client_for(recorder))

    assert run(locator.locate(HERE)) == Municipality("016018", "Bariano")

    query = recorder.queries[0]
    assert "is_in(45.5126,9.6366)" in query
    assert '"admin_level"="8"' in query
    assert "out tags;" in query


def test_locator_caches_per_rounded_point():
    recorder = Recorder({"elements": [BARIANO_AREA]})
    locator = OverpassMunicipalityLocator(client_for(recorder))
    run(locator.locate(HERE))
    run(locator.locate(GeoPoint(45.51262, 9.63664)))  # stessa cella da ~10 m
    assert len(recorder.requests) == 1
    run(locator.locate(GeoPoint(45.5200, 9.6366)))
    assert len(recorder.requests) == 2


def test_locator_caches_a_missing_municipality():
    recorder = Recorder({"elements": []})
    locator = OverpassMunicipalityLocator(client_for(recorder))
    assert run(locator.locate(HERE)) is None
    assert run(locator.locate(HERE)) is None
    assert len(recorder.requests) == 1


@pytest.mark.parametrize(
    "recorder",
    [
        Recorder(status=504, payload={}),
        Recorder(error=httpx.ReadTimeout("lento")),
        Recorder(body=b"{non json"),
        Recorder(payload={"elements": 3}),
    ],
)
def test_locator_returns_none_on_any_failure(recorder, caplog):
    with caplog.at_level(logging.WARNING):
        assert run(OverpassMunicipalityLocator(client_for(recorder)).locate(HERE)) is None
    assert any(r.levelno == logging.WARNING for r in caplog.records)


def test_parse_municipality_picks_the_first_valid_area_and_normalises_the_code():
    elements = [
        {"type": "area", "tags": {"name": "Senza codice"}},
        {"type": "area", "tags": {"name": "Codice rotto", "ref:ISTAT": "abc"}},
        {"type": "area", "tags": "boh"},
        {"type": "area", "tags": {"name": "Bariano", "ref:ISTAT": "16018"}},  # zero iniziale perso
    ]
    assert parse_municipality(elements) == Municipality("016018", "Bariano")
    assert parse_municipality([]) is None
    assert parse_municipality([{"type": "area", "tags": {"ref:ISTAT": "016018"}}]) is None


def test_client_ignores_elements_that_are_not_objects():
    recorder = Recorder(body=json.dumps({"elements": [1, {"a": 1}]}).encode())
    assert run(client_for(recorder).query("x")) == [{"a": 1}]


# ── mirror di riserva ──────────────────────────────────────────────────────
MIRROR = "https://mirror.example/api/interpreter"


def test_client_falls_back_to_the_next_mirror_on_server_errors_and_timeouts():
    seen: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(str(request.url))
        if request.url.host == "overpass.example":
            return httpx.Response(502)
        if request.url.host == "slow.example":
            raise httpx.ReadTimeout("lento", request=request)
        return httpx.Response(200, json={"elements": [{"ok": True}]})

    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    client = OverpassClient(http, [URL, "https://slow.example/api/interpreter", MIRROR])

    assert run(client.query("x")) == [{"ok": True}]
    assert [httpx.URL(u).host for u in seen] == [
        "overpass.example",
        "slow.example",
        "mirror.example",
    ]


def test_client_raises_the_last_error_when_every_mirror_fails():
    http = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(503)))
    client = OverpassClient(http, [URL, MIRROR])
    with pytest.raises(httpx.HTTPStatusError):
        run(client.query("x"))


def test_client_does_not_try_other_mirrors_on_a_bad_request():
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.host)
        return httpx.Response(400)

    client = OverpassClient(
        httpx.AsyncClient(transport=httpx.MockTransport(handler)), [URL, MIRROR]
    )
    with pytest.raises(httpx.HTTPStatusError):
        run(client.query("x"))
    assert calls == ["overpass.example"]  # la query è sbagliata: un altro server non aiuta


def test_client_requires_at_least_one_url():
    with pytest.raises(ValueError, match="almeno un URL"):
        OverpassClient(httpx.AsyncClient(), [])
