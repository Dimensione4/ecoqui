"""`GET /v1/collection-centres`: app FastAPI vera con fonti e orologio finti."""

from __future__ import annotations

from datetime import UTC, datetime

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("multipart")
pytest.importorskip("jwt")
pytest.importorskip("cryptography")

from fastapi.testclient import TestClient

from ecoqui.adapters.inbound.http.app import HttpOptions, build_app
from ecoqui.adapters.inbound.http.auth import JwtVerifier
from ecoqui.adapters.inbound.http.deps import HttpDependencies
from ecoqui.adapters.inbound.http.rate_limit import InMemoryRateLimiter
from ecoqui.adapters.outbound.disposal.registry import RegistryCentreSource
from ecoqui.application.fakes import (
    FixedClock,
    FixedMunicipality,
    FixedMunicipalityLocator,
    InMemoryCentreSource,
    InMemoryPhotoStorage,
    InMemoryProfileRepository,
    InMemoryReportRepository,
    RecordingPublisher,
    SequentialIds,
    StaticEnvironment,
    StubClassifier,
)
from ecoqui.application.use_cases.centres import CollectionCentreService, CompositeCentreSource
from ecoqui.application.use_cases.profiles import ProfileService
from ecoqui.application.use_cases.reports import ReportService
from ecoqui.domain.disposal.centres import Municipality
from integration_support import AUDIENCE, ISSUER, SigningKey

pytestmark = pytest.mark.integration

ISOLA = (45.50613, 9.70098)
# Lunedì 7 dicembre 2026, 14:30 a Roma: l'isola di Bariano è aperta.
OPEN_MOMENT = datetime(2026, 12, 7, 13, 30, tzinfo=UTC)
URL = "/v1/collection-centres"


def make_client(
    signing_key: SigningKey,
    *,
    sources=None,
    locator=None,
    now: datetime = OPEN_MOMENT,
    read_limit: int = 1000,
) -> TestClient:
    clock = FixedClock(now)
    service = ReportService(
        reports=InMemoryReportRepository(),
        photos=InMemoryPhotoStorage(),
        classifier=StubClassifier(),
        environment=StaticEnvironment(),
        events=RecordingPublisher(),
        clock=clock,
        ids=SequentialIds(),
        municipalities=FixedMunicipality(),
    )
    centres = CollectionCentreService(
        source=CompositeCentreSource(sources if sources is not None else [RegistryCentreSource()]),
        locator=locator or FixedMunicipalityLocator(),
        clock=clock,
    )
    deps = HttpDependencies(
        service=service,
        photos=service.photos,
        centres=centres,
        profiles=ProfileService(profiles=InMemoryProfileRepository(), clock=FixedClock()),
        verifier=JwtVerifier(signing_key.public_pem, issuer=ISSUER, audience=AUDIENCE),
        rate_limiter=InMemoryRateLimiter(limit=1000),
        max_upload_bytes=1_000_000,
        rate_limit_per_minute=1000,
        rate_limit_read_per_minute=read_limit,
        rate_limit_nearby_per_minute=1000,
    )
    options = HttpOptions(
        cors_origins=(), max_request_bytes=5_000_000, docs_enabled=False, hsts_enabled=False
    )
    return TestClient(build_app(deps, options))


@pytest.fixture
def client(signing_key: SigningKey) -> TestClient:
    return make_client(signing_key)


def test_response_matches_the_agreed_contract_exactly(client):
    response = client.get(URL, params={"lat": ISOLA[0], "lon": ISOLA[1]})

    assert response.status_code == 200
    assert response.json() == {
        "municipality": {"code": "016018", "name": "Bariano"},
        "centres": [
            {
                "id": "bariano-isola-ecologica",
                "name": "Isola ecologica di Bariano",
                "municipality_name": "Bariano",
                "address": "Via IV Novembre, Bariano (BG)",
                "location": {"lat": 45.50613, "lon": 9.70098},
                "distance_m": 0,
                "opening_hours": [
                    {"weekday": 1, "opens": "14:00", "closes": "17:00"},
                    {"weekday": 3, "opens": "14:00", "closes": "17:00"},
                    {"weekday": 6, "opens": "09:00", "closes": "12:00"},
                    {"weekday": 6, "opens": "14:00", "closes": "17:00"},
                ],
                "opening_hours_raw": "Mo,We 14:00-17:00; Sa 09:00-12:00,14:00-17:00",
                "open_now": True,
                "source": {
                    "name": "Comune di Bariano",
                    "url": (
                        "https://www.comune.bariano.bg.it/amministrazione/uffici/"
                        "servizio-ecologia-isola-ecologica"
                    ),
                },
                "verified_on": "2026-12-03",
            }
        ],
    }


def test_is_public_and_cacheable_for_ten_minutes(client):
    response = client.get(URL, params={"lat": ISOLA[0], "lon": ISOLA[1]})  # senza token
    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "public, max-age=600"


def test_open_now_is_false_outside_the_opening_hours(signing_key):
    # Martedì 8 dicembre 2026, 15:00 a Roma: l'isola è chiusa.
    closed = make_client(signing_key, now=datetime(2026, 12, 8, 14, 0, tzinfo=UTC))
    centre = closed.get(URL, params={"lat": ISOLA[0], "lon": ISOLA[1]}).json()["centres"][0]
    assert centre["open_now"] is False


def test_distance_is_in_metres_and_radius_defaults_to_fifteen_kilometres(client):
    # Bariano centro è a ~5 km dall'isola: dentro il raggio di default (15 km), fuori da 1 km.
    near = client.get(URL, params={"lat": 45.5126, "lon": 9.6366}).json()["centres"]
    assert len(near) == 1
    assert 4_500 < near[0]["distance_m"] < 5_500
    assert isinstance(near[0]["distance_m"], int)
    tight = client.get(URL, params={"lat": 45.5126, "lon": 9.6366, "radius_m": 1000}).json()
    assert tight["centres"] == []


def test_radius_is_clamped_not_rejected(client):
    tiny = client.get(URL, params={"lat": 45.5126, "lon": 9.6366, "radius_m": 5})
    huge = client.get(URL, params={"lat": 45.5126, "lon": 9.6366, "radius_m": 9_999_999})
    assert tiny.status_code == huge.status_code == 200
    assert tiny.json()["centres"] == []
    assert len(huge.json()["centres"]) == 1


def test_empty_result_and_unknown_municipality_are_null_and_empty_list(signing_key):
    nowhere = make_client(
        signing_key,
        sources=[InMemoryCentreSource([])],
        locator=FixedMunicipalityLocator(municipality=None),
    )
    assert nowhere.get(URL, params={"lat": 0, "lon": 0}).json() == {
        "municipality": None,
        "centres": [],
    }


def test_a_failing_source_still_returns_the_others(signing_key):
    client = make_client(
        signing_key, sources=[InMemoryCentreSource(fail=True), RegistryCentreSource()]
    )
    response = client.get(URL, params={"lat": ISOLA[0], "lon": ISOLA[1]})
    assert response.status_code == 200
    assert len(response.json()["centres"]) == 1


def test_locator_municipality_is_reported(signing_key):
    client = make_client(
        signing_key,
        locator=FixedMunicipalityLocator(Municipality("016024", "Treviglio")),
    )
    body = client.get(URL, params={"lat": 45.52, "lon": 9.59}).json()
    assert body["municipality"] == {"code": "016024", "name": "Treviglio"}


@pytest.mark.parametrize(
    "params",
    [
        {"lat": 91, "lon": 9},
        {"lat": -91, "lon": 9},
        {"lat": 45, "lon": 181},
        {"lat": 45},
        {"lon": 9},
        {"lat": "abc", "lon": 9},
        {"lat": 45, "lon": 9, "radius_m": 0},
        {"lat": 45, "lon": 9, "radius_m": -5},
        {"lat": 45, "lon": 9, "radius_m": "nan"},
    ],
)
def test_invalid_query_parameters_are_422(client, params):
    assert client.get(URL, params=params).status_code == 422


def test_it_uses_the_read_rate_limit(signing_key):
    client = make_client(signing_key, read_limit=2)
    codes = [client.get(URL, params={"lat": 45, "lon": 9}).status_code for _ in range(3)]
    assert codes == [200, 200, 429]
