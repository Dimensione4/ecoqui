"""API end-to-end: app FastAPI vera, adapter in memoria, JWT firmati con una chiave di test."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("multipart")
pytest.importorskip("jwt")
pytest.importorskip("cryptography")

from fastapi.testclient import TestClient

from ecoqui.adapters.inbound.http.app import HttpOptions, build_app
from ecoqui.adapters.inbound.http.auth import JwtVerifier, TokenVerifier
from ecoqui.adapters.inbound.http.deps import HttpDependencies
from ecoqui.adapters.inbound.http.rate_limit import InMemoryRateLimiter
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
from ecoqui.application.ports import ConcurrencyError
from ecoqui.application.use_cases.centres import CollectionCentreService, CompositeCentreSource
from ecoqui.application.use_cases.profiles import ProfileService
from ecoqui.application.use_cases.reports import ReportService
from ecoqui.domain.reports.waste import Classification, Packaging, Volume, WasteCategory
from integration_support import AUDIENCE, ISSUER, SigningKey, generate_ed25519

pytestmark = pytest.mark.integration

BARIANO = "016018"  # il Comune di FixedMunicipality
ALTRO_COMUNE = "016999"
LAT, LON = 45.6504, 9.7872  # coordinate "esatte" di prova
JPEG = ("foto.jpg", b"\xff\xd8\xff-finto", "image/jpeg")


class FailingSaveRepository(InMemoryReportRepository):
    async def save(self, report):  # simula chi ha scritto prima di noi
        raise ConcurrencyError(report.id)


def make_client(  # noqa: PLR0913
    signing_key: SigningKey,
    *,
    repo: InMemoryReportRepository | None = None,
    profile_repo: InMemoryProfileRepository | None = None,
    classifier: StubClassifier | None = None,
    rate_limit: int = 1000,
    read_limit: int = 1000,
    nearby_limit: int = 1000,
    max_request_bytes: int = 5_000_000,
    cors_origins: tuple[str, ...] = (),
    prod: bool = False,
    verifier: TokenVerifier | None = None,
) -> TestClient:
    service = ReportService(
        reports=repo or InMemoryReportRepository(),
        photos=InMemoryPhotoStorage(),
        classifier=classifier or StubClassifier(),
        environment=StaticEnvironment(),
        events=RecordingPublisher(),
        clock=FixedClock(),
        ids=SequentialIds(),
        municipalities=FixedMunicipality(),
    )
    deps = HttpDependencies(
        service=service,
        photos=service.photos,
        centres=CollectionCentreService(
            source=CompositeCentreSource([InMemoryCentreSource()]),
            locator=FixedMunicipalityLocator(),
            clock=FixedClock(),
        ),
        profiles=ProfileService(
            profiles=profile_repo or InMemoryProfileRepository(), clock=FixedClock()
        ),
        verifier=verifier or JwtVerifier(signing_key.public_pem, issuer=ISSUER, audience=AUDIENCE),
        rate_limiter=InMemoryRateLimiter(limit=rate_limit),
        max_upload_bytes=1_000_000,
        rate_limit_per_minute=rate_limit,
        rate_limit_read_per_minute=read_limit,
        rate_limit_nearby_per_minute=nearby_limit,
    )
    options = HttpOptions(
        cors_origins=cors_origins,
        max_request_bytes=max_request_bytes,
        docs_enabled=not prod,
        hsts_enabled=prod,
    )
    return TestClient(build_app(deps, options))


@pytest.fixture
def client(signing_key: SigningKey) -> TestClient:
    return make_client(signing_key)


def submit(client: TestClient, headers: dict[str, str], **extra) -> dict:
    response = client.post(
        "/v1/reports",
        data={"lat": str(LAT), "lon": str(LON), "description": "Sacchi vicino al fiume", **extra},
        files=[("photos", JPEG)],
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()


# ── invio e riservatezza ───────────────────────────────────────────────────
def test_submit_requires_authentication(client):
    response = client.post("/v1/reports", data={"lat": "45", "lon": "9"}, files=[("photos", JPEG)])
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "auth.required"
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_submit_returns_public_location_and_hides_reporter_from_citizens(client, bearer):
    created = submit(client, bearer("u-1"))

    assert created["status"] == "submitted"
    assert created["location"] == {"lat": LAT, "lon": LON, "precise": False}
    assert created["accuracy_m"] is None
    assert created["classification"]["category"] == "plastic"
    assert created["priority"] is not None
    assert created["is_mine"] is True
    assert created["reporter_id"] is None
    assert len(created["photo_urls"]) == 1

    other = client.get(f"/v1/reports/{created['id']}", headers=bearer("u-2")).json()
    assert other["is_mine"] is False
    assert other["reporter_id"] is None
    assert other["location"]["precise"] is False

    anonymous = client.get(f"/v1/reports/{created['id']}").json()
    assert anonymous["location"] == {"lat": LAT, "lon": LON, "precise": False}
    assert anonymous["reporter_id"] is None


def test_municipality_sees_exact_location_and_reporter(client, bearer):
    created = submit(client, bearer("u-1"))

    seen = client.get(
        f"/v1/reports/{created['id']}",
        headers=bearer("m-1", "municipality", municipality_code=BARIANO),
    ).json()

    assert seen["location"] == {"lat": LAT, "lon": LON, "precise": True}
    assert seen["reporter_id"] == "u-1"


def test_submit_validates_photos_and_coordinates(client, bearer):
    headers = bearer("u-1")
    no_photo = client.post("/v1/reports", data={"lat": "45", "lon": "9"}, headers=headers)
    assert no_photo.status_code == 422
    assert no_photo.json()["error"]["code"] == "request.invalid"

    six = client.post(
        "/v1/reports",
        data={"lat": "45", "lon": "9"},
        files=[("photos", JPEG)] * 6,
        headers=headers,
    )
    assert six.status_code == 422
    assert six.json()["error"]["code"] == "report.photos_count"

    bad_lat = client.post(
        "/v1/reports", data={"lat": "95", "lon": "9"}, files=[("photos", JPEG)], headers=headers
    )
    assert bad_lat.status_code == 422


def test_submit_survives_ai_outage(signing_key, bearer):
    client = make_client(signing_key, classifier=StubClassifier(fail=True))
    created = submit(client, bearer("u-1"))
    assert created["classification"] is None
    assert created["needs_human_review"] is True


# ── ciclo di vita ──────────────────────────────────────────────────────────
def test_full_lifecycle(client, bearer):
    created = submit(client, bearer("u-1"))
    url = f"/v1/reports/{created['id']}"

    own = client.post(f"{url}/confirm", headers=bearer("u-1"))
    assert own.status_code == 409
    assert own.json()["error"]["code"] == "report.self_confirm"

    for user in ("u-2", "u-3", "u-4"):
        confirmed = client.post(f"{url}/confirm", headers=bearer(user))
        assert confirmed.status_code == 200
    assert confirmed.json()["status"] == "verified"
    assert confirmed.json()["confirmed_by_me"] is True
    assert confirmed.json()["confirmations"] == 3

    taken = client.post(f"{url}/take-charge", headers=bearer("u-5")).json()
    assert taken["status"] == "in_progress"
    assert taken["assigned_to_me"] is True
    assert taken["location"]["precise"] is True  # l'assegnatario vede la posizione esatta
    assert taken["assignee_id"] is None  # ...ma non ottiene campi riservati al Comune

    cleaned = client.post(f"{url}/cleaned", files={"photo": JPEG}, headers=bearer("u-5")).json()
    assert cleaned["status"] == "cleaned"
    assert cleaned["location"]["precise"] is False  # a lavoro finito non serve più il punto esatto
    assert cleaned["after_photo_url"]

    by_citizen = client.post(f"{url}/close", headers=bearer("u-5"))
    assert by_citizen.status_code == 409
    assert by_citizen.json()["error"]["code"] == "report.authority_only"

    closed = client.post(
        f"{url}/close", headers=bearer("m-1", "municipality", municipality_code=BARIANO)
    ).json()
    assert closed["status"] == "closed"
    assert closed["assignee_id"] == "u-5"


def test_reject_is_for_the_municipality_only(client, bearer):
    created = submit(client, bearer("u-1"))
    url = f"/v1/reports/{created['id']}/reject"

    denied = client.post(url, json={"reason": "no"}, headers=bearer("u-2"))
    assert denied.status_code == 409

    empty = client.post(
        url, json={"reason": ""}, headers=bearer("m-1", "municipality", municipality_code=BARIANO)
    )
    assert empty.status_code == 422

    ok = client.post(
        url,
        json={"reason": "Duplicato"},
        headers=bearer("m-1", "municipality", municipality_code=BARIANO),
    )
    assert ok.status_code == 200
    assert ok.json()["status"] == "rejected"
    assert ok.json()["rejection_reason"] == "Duplicato"


def test_hazardous_waste_cannot_be_taken_by_citizens(signing_key, bearer):
    hazardous = StubClassifier(
        result=Classification(
            category=WasteCategory.HAZARDOUS,
            confidence=0.9,
            volume=Volume.MEDIUM,
            packaging=Packaging.LOOSE,
            model_version="stub",
        )
    )
    client = make_client(signing_key, classifier=hazardous)
    created = submit(client, bearer("u-1"))
    url = f"/v1/reports/{created['id']}"
    client.post(
        f"{url}/confirm", headers=bearer("m-1", "municipality", municipality_code=BARIANO)
    )  # il Comune verifica

    response = client.post(f"{url}/take-charge", headers=bearer("u-2"))

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "report.authority_only"
    assert created["advice"]["destination"] == "do_not_touch"


def test_submit_pin_is_precise_to_about_one_metre_for_everyone(client, bearer):
    response = client.post(
        "/v1/reports",
        data={"lat": "45.6504449", "lon": "9.7872551"},
        files=[("photos", JPEG)],
        headers=bearer("u-1"),
    )
    assert response.status_code == 201, response.text
    assert response.json()["location"] == {"lat": 45.65044, "lon": 9.78726, "precise": False}


def test_submit_accepts_and_exposes_gps_accuracy(client, bearer):
    created = submit(client, bearer("u-1"), accuracy_m="7.46")
    assert created["accuracy_m"] == 7.5
    fetched = client.get(f"/v1/reports/{created['id']}").json()
    assert fetched["accuracy_m"] == 7.5


@pytest.mark.parametrize("accuracy", ["0", "-1", "5000.1", "abc"])
def test_submit_rejects_invalid_gps_accuracy(client, bearer, accuracy):
    response = client.post(
        "/v1/reports",
        data={"lat": str(LAT), "lon": str(LON), "accuracy_m": accuracy},
        files=[("photos", JPEG)],
        headers=bearer("u-1"),
    )
    assert response.status_code == 422


# ── firma di chi segnala e sintesi AI ──────────────────────────────────────
def test_report_shows_the_reporter_signature_but_never_the_account(signing_key, bearer):
    profiles = InMemoryProfileRepository()
    client = make_client(signing_key, profile_repo=profiles)
    client.put(
        "/v1/me/profile", json={"display_name": "Mario", "avatar": "fox"}, headers=bearer("u-1")
    )

    created = submit(client, bearer("u-1"))

    assert created["reporter"] == {"display_name": "Mario", "avatar": "fox"}
    for viewer in (None, bearer("u-2")):
        seen = client.get(f"/v1/reports/{created['id']}", headers=viewer).json()
        assert seen["reporter"] == {"display_name": "Mario", "avatar": "fox"}
        assert seen["reporter_id"] is None
        assert "u-1" not in json.dumps(seen["reporter"])


def test_reporter_without_profile_is_a_citizen_with_the_default_avatar(client, bearer):
    created = submit(client, bearer("u-1"))
    assert created["reporter"] == {"display_name": "Un cittadino", "avatar": "seedling"}


def test_nearby_looks_up_all_profiles_in_one_query(signing_key, bearer):
    profiles = InMemoryProfileRepository()
    client = make_client(signing_key, profile_repo=profiles)
    for user in ("u-1", "u-2", "u-3"):
        client.put("/v1/me/profile", json={"display_name": f"Utente {user}"}, headers=bearer(user))
        submit(client, bearer(user))
    profiles.lookups.clear()

    items = client.get("/v1/reports/nearby", params={"lat": LAT, "lon": LON}).json()["items"]

    assert sorted(i["reporter"]["display_name"] for i in items) == [
        "Utente u-1",
        "Utente u-2",
        "Utente u-3",
    ]
    assert len(profiles.lookups) == 1


def test_classification_summary_is_exposed_and_kept_by_the_human_review(client, bearer):
    created = submit(client, bearer("u-1"))
    assert created["classification"]["summary"] == "Rifiuti di plastica in sacchi abbandonati"

    client.post(
        f"/v1/reports/{created['id']}/confirm",
        headers=bearer("m-1", "municipality", municipality_code=BARIANO),
    )
    kept = client.post(
        f"/v1/reports/{created['id']}/classification",
        json={"category": "metal", "volume": "small", "packaging": "loose"},
        headers=bearer("m-1", "municipality", municipality_code=BARIANO),
    ).json()
    assert kept["classification"]["by_human"] is True
    assert kept["classification"]["summary"] == "Rifiuti di plastica in sacchi abbandonati"

    replaced = client.post(
        f"/v1/reports/{created['id']}/classification",
        json={
            "category": "metal",
            "volume": "small",
            "packaging": "loose",
            "summary": "Una bicicletta arrugginita",
        },
        headers=bearer("m-1", "municipality", municipality_code=BARIANO),
    ).json()
    assert replaced["classification"]["summary"] == "Una bicicletta arrugginita"


def test_review_rejects_a_summary_longer_than_140_characters(client, bearer):
    created = submit(client, bearer("u-1"))
    response = client.post(
        f"/v1/reports/{created['id']}/classification",
        json={"category": "metal", "volume": "small", "packaging": "loose", "summary": "x" * 141},
        headers=bearer("m-1", "municipality", municipality_code=BARIANO),
    )
    assert response.status_code == 422


# ── ricerca ────────────────────────────────────────────────────────────────
def test_nearby_filters_by_radius_and_status_and_coarsens(client, bearer):
    near = submit(client, bearer("u-1"))
    far = client.post(
        "/v1/reports",
        data={"lat": "45.70", "lon": str(LON)},  # ~5,5 km più a nord
        files=[("photos", JPEG)],
        headers=bearer("u-1"),
    ).json()

    found = client.get("/v1/reports/nearby", params={"lat": LAT, "lon": LON, "radius_m": 2000})
    assert found.status_code == 200
    items = found.json()["items"]
    assert [i["id"] for i in items] == [near["id"]]
    assert items[0]["location"]["precise"] is False
    assert far["id"] not in [i["id"] for i in items]

    verified = client.get(
        "/v1/reports/nearby", params={"lat": LAT, "lon": LON, "status": "verified"}
    )
    assert verified.json()["items"] == []

    multi = client.get(
        "/v1/reports/nearby",
        params={"lat": LAT, "lon": LON, "radius_m": 10_000, "status": ["submitted", "closed"]},
    )
    assert len(multi.json()["items"]) == 2


@pytest.mark.parametrize(
    "params",
    [
        {"lat": 45, "lon": 9, "radius_m": 0},
        {"lat": 45, "lon": 9, "radius_m": 249},
        {"lat": 45, "lon": 9, "radius_m": 26_000},
        {"lat": 91, "lon": 9},
        {"lat": 45, "lon": 9, "status": "boh"},
        {"lat": 45},
    ],
)
def test_nearby_rejects_bad_parameters(client, params):
    response = client.get("/v1/reports/nearby", params=params)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "request.invalid"


def test_unknown_report_is_404_with_standard_body(client):
    response = client.get("/v1/reports/non-esiste")
    assert response.status_code == 404
    assert response.json() == {
        "error": {"code": "report.not_found", "message": "Segnalazione non trovata"}
    }


def test_photo_is_served_with_fixed_content_type(client, bearer):
    created = submit(client, bearer("u-1"))
    response = client.get(created["photo_urls"][0])
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/webp"
    assert response.headers["cache-control"] == "private, max-age=3600"
    assert client.get("/v1/photos/../../etc/passwd").status_code in (404, 422)
    assert client.get("/v1/photos/inesistente.webp").status_code == 404


# ── errori ─────────────────────────────────────────────────────────────────
def test_concurrency_conflict_maps_to_409(signing_key, bearer):
    client = make_client(signing_key, repo=FailingSaveRepository())
    created = submit(client, bearer("u-1"))

    response = client.post(f"/v1/reports/{created['id']}/confirm", headers=bearer("u-2"))

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "report.concurrency"


def test_unexpected_errors_do_not_leak_details(signing_key, bearer):
    class Boom(InMemoryReportRepository):
        async def get(self, report_id):
            raise RuntimeError("password=segretissima host=db.interno")

    client = TestClient(make_client(signing_key, repo=Boom()).app, raise_server_exceptions=False)
    response = client.get("/v1/reports/x")

    assert response.status_code == 500
    assert response.json() == {"error": {"code": "internal_error", "message": "Errore interno"}}
    assert "segretissima" not in response.text


# ── JWT ────────────────────────────────────────────────────────────────────
def _b64(data: dict) -> bytes:
    return base64.urlsafe_b64encode(json.dumps(data).encode()).rstrip(b"=")


def _forged(signing_key: SigningKey, kind: str) -> str:
    payload = {"sub": "u-evil", "iss": ISSUER, "aud": AUDIENCE, "exp": 4_102_444_800}
    if kind == "alg_none":
        return (_b64({"alg": "none", "typ": "JWT"}) + b"." + _b64(payload) + b".").decode()
    # confusione di algoritmi: HS256 firmato usando la chiave *pubblica* come segreto HMAC
    signing_input = _b64({"alg": "HS256", "typ": "JWT"}) + b"." + _b64(payload)
    mac = hmac.new(signing_key.public_pem.encode(), signing_input, hashlib.sha256).digest()
    return (signing_input + b"." + base64.urlsafe_b64encode(mac).rstrip(b"=")).decode()


@pytest.mark.parametrize(
    "case",
    [
        "municipality_without_code",
        "municipality_bad_code",
        "expired",
        "issuer",
        "audience",
        "other_key",
        "no_exp",
        "bad_role",
        "alg_none",
        "hs256",
        "junk",
    ],
)
def test_invalid_tokens_are_rejected(client, make_token, signing_key, case):
    token = {
        "expired": lambda: make_token("u-1", expires_in=-3600),
        "issuer": lambda: make_token("u-1", issuer="https://evil"),
        "audience": lambda: make_token("u-1", audience="altra-api"),
        "other_key": lambda: make_token("u-1", key=generate_ed25519()),
        "no_exp": lambda: make_token("u-1", drop=("exp",)),
        "bad_role": lambda: make_token("u-1", role="superuser"),
        "municipality_without_code": lambda: make_token("m-1", role="municipality"),
        "municipality_bad_code": lambda: make_token(
            "m-1", role="municipality", municipality_code="16018"
        ),
        "alg_none": lambda: _forged(signing_key, "alg_none"),
        "hs256": lambda: _forged(signing_key, "hs256"),
        "junk": lambda: "non.un.jwt",
    }[case]()

    response = client.post(
        "/v1/reports",
        data={"lat": "45", "lon": "9"},
        files=[("photos", JPEG)],
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "auth.invalid_token"


def test_invalid_token_on_public_read_is_still_an_error(client):
    response = client.get("/v1/reports/x", headers={"Authorization": "Bearer junk"})
    assert response.status_code == 401


# ── sicurezza HTTP ─────────────────────────────────────────────────────────
def test_security_headers_on_every_response(client):
    for response in (client.get("/healthz"), client.get("/v1/reports/x"), client.get("/nope")):
        h = response.headers
        assert "default-src 'none'" in h["content-security-policy"]
        assert h["x-content-type-options"] == "nosniff"
        assert h["referrer-policy"] == "no-referrer"
        assert "geolocation=()" in h["permissions-policy"]
        assert "strict-transport-security" not in h  # solo in produzione


def test_production_mode_enables_hsts_and_hides_docs(signing_key):
    client = make_client(signing_key, prod=True)
    assert "max-age" in client.get("/healthz").headers["strict-transport-security"]
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404


def test_docs_available_in_development(client):
    assert client.get("/openapi.json").status_code == 200
    assert client.get("/healthz").json() == {"status": "ok"}


def test_cors_allows_only_listed_origins(signing_key):
    client = make_client(signing_key, cors_origins=("https://app.ecoqui.it",))
    preflight = {
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization",
    }

    ok = client.options("/v1/reports", headers={"Origin": "https://app.ecoqui.it", **preflight})
    assert ok.headers["access-control-allow-origin"] == "https://app.ecoqui.it"
    assert "access-control-allow-credentials" not in ok.headers

    bad = client.options("/v1/reports", headers={"Origin": "https://evil.example", **preflight})
    assert "access-control-allow-origin" not in bad.headers


def test_wildcard_cors_is_refused(signing_key):
    with pytest.raises(ValueError, match="CORS"):
        make_client(signing_key, cors_origins=("*",))


def test_rate_limit_applies_to_posts_per_user(signing_key, bearer):
    client = make_client(signing_key, rate_limit=2)
    headers = bearer("u-1")
    statuses = [client.post("/v1/reports/x/confirm", headers=headers).status_code for _ in range(3)]

    assert statuses == [404, 404, 429]
    limited = client.post("/v1/reports/x/confirm", headers=headers)
    assert limited.json()["error"]["code"] == "rate_limit.exceeded"
    assert int(limited.headers["retry-after"]) >= 1
    # un altro utente (stesso IP) ha il suo contatore
    assert client.post("/v1/reports/x/confirm", headers=bearer("u-2")).status_code == 404
    # le letture non sono limitate
    assert client.get("/v1/reports/x").status_code == 404


def test_body_size_limit_with_content_length(signing_key, bearer):
    client = make_client(signing_key, max_request_bytes=2_000)
    response = client.post(
        "/v1/reports",
        data={"lat": "45", "lon": "9"},
        files=[("photos", ("a.jpg", b"x" * 5_000, "image/jpeg"))],
        headers=bearer("u-1"),
    )
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "http.413"


def test_body_size_limit_on_streamed_body_without_content_length(signing_key, bearer):
    client = make_client(signing_key, max_request_bytes=2_000)

    def chunks():
        for _ in range(5):
            yield b"x" * 1_000

    response = client.post(
        "/v1/reports/x/reject",
        content=chunks(),
        headers={
            **bearer("m-1", "municipality", municipality_code=BARIANO),
            "Content-Type": "application/json",
        },
    )
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "http.413"


def test_per_file_limit(signing_key, bearer):
    client = make_client(signing_key)  # max_upload_bytes = 1 MB
    response = client.post(
        "/v1/reports",
        data={"lat": "45", "lon": "9"},
        files=[("photos", ("a.jpg", b"\xff\xd8\xff" + b"x" * 1_100_000, "image/jpeg"))],
        headers=bearer("u-1"),
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "photo.too_large"


# ── governance: Comune competente, ruoli, revisione ────────────────────────
def other_comune(bearer, user: str = "m-2") -> dict[str, str]:
    return bearer(user, "municipality", municipality_code=ALTRO_COMUNE)


def comune(bearer) -> dict[str, str]:
    return bearer("m-1", "municipality", municipality_code=BARIANO)


def test_operator_of_another_municipality_gets_403_everywhere(client, bearer):
    created = submit(client, bearer("u-1"))
    url = f"/v1/reports/{created['id']}"
    headers = other_comune(bearer)
    review = {"category": "paper", "volume": "small", "packaging": "bagged"}

    attempts = [
        client.post(f"{url}/confirm", headers=headers),
        client.post(f"{url}/close", headers=headers),
        client.post(f"{url}/reject", json={"reason": "No"}, headers=headers),
        client.post(f"{url}/classification", json=review, headers=headers),
    ]

    for response in attempts:
        assert response.status_code == 403, response.text
        assert response.json()["error"]["code"] == "report.other_municipality"
    seen = client.get(url, headers=headers).json()
    assert seen["location"]["precise"] is False  # per lui è un estraneo
    assert seen["reporter_id"] is None
    assert seen["status"] == "submitted"


def test_admin_governs_every_municipality(client, bearer):
    created = submit(client, bearer("u-1"))
    admin = bearer("a-1", "admin")

    confirmed = client.post(f"/v1/reports/{created['id']}/confirm", headers=admin).json()

    assert confirmed["status"] == "verified"
    assert confirmed["location"]["precise"] is True
    assert confirmed["reporter_id"] == "u-1"


def test_citizen_cannot_take_charge_of_unclassified_report_until_reviewed(signing_key, bearer):
    client = make_client(signing_key, classifier=StubClassifier(fail=True))
    created = submit(client, bearer("u-1"))
    url = f"/v1/reports/{created['id']}"
    client.post(f"{url}/confirm", headers=comune(bearer))  # il Comune la verifica

    blocked = client.post(f"{url}/take-charge", headers=bearer("u-2"))
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "report.needs_review"

    review = {"category": "plastic", "volume": "small", "packaging": "bagged"}
    reviewed = client.post(f"{url}/classification", json=review, headers=comune(bearer))
    assert reviewed.status_code == 200
    assert reviewed.json()["classification"]["by_human"] is True
    assert reviewed.json()["needs_human_review"] is False

    taken = client.post(f"{url}/take-charge", headers=bearer("u-2"))
    assert taken.status_code == 200
    assert taken.json()["status"] == "in_progress"


def test_classification_review_is_for_the_competent_municipality_and_validates_input(
    client, bearer
):
    created = submit(client, bearer("u-1"))
    url = f"/v1/reports/{created['id']}/classification"
    body = {"category": "hazardous", "volume": "medium", "packaging": "loose"}

    by_citizen = client.post(url, json=body, headers=bearer("u-2"))
    assert by_citizen.status_code == 409
    assert by_citizen.json()["error"]["code"] == "report.authority_only"

    for bad in (
        {**body, "category": "magia"},
        {**body, "volume": "enorme"},
        {"category": "paper"},
        {**body, "confidence": 1},
    ):
        assert client.post(url, json=bad, headers=comune(bearer)).status_code == 422

    ok = client.post(url, json=body, headers=comune(bearer)).json()
    assert ok["classification"]["category"] == "hazardous"
    assert ok["is_hazardous"] is True
    assert ok["advice"]["destination"] == "do_not_touch"


def test_release_by_assignee_or_municipality_returns_report_to_verified(client, bearer):
    created = submit(client, bearer("u-1"))
    url = f"/v1/reports/{created['id']}"
    client.post(f"{url}/confirm", headers=comune(bearer))

    client.post(f"{url}/take-charge", headers=bearer("u-5"))
    stranger = client.post(f"{url}/release", headers=bearer("u-6"))
    assert stranger.status_code == 409
    assert stranger.json()["error"]["code"] == "report.not_assignee"
    # un operatore di un altro Comune non è "chi l'ha preso" né il Comune competente
    assert client.post(f"{url}/release", headers=other_comune(bearer)).status_code == 409

    released = client.post(f"{url}/release", headers=bearer("u-5")).json()
    assert released["status"] == "verified"
    assert released["assigned_to_me"] is False
    assert released["location"]["precise"] is False

    not_in_progress = client.post(f"{url}/release", headers=bearer("u-5"))
    assert not_in_progress.status_code == 409

    client.post(f"{url}/take-charge", headers=bearer("u-7"))
    by_comune = client.post(f"{url}/release", headers=comune(bearer))
    assert by_comune.status_code == 200
    assert by_comune.json()["status"] == "verified"
    assert client.post(f"{url}/release", headers={}).status_code == 401


def test_exact_location_for_assignee_only_while_in_progress(client, bearer):
    created = submit(client, bearer("u-1"))
    url = f"/v1/reports/{created['id']}"
    client.post(f"{url}/confirm", headers=comune(bearer))
    client.post(f"{url}/take-charge", headers=bearer("u-5"))

    assert client.get(url, headers=bearer("u-5")).json()["location"]["precise"] is True
    assert client.get(url, headers=bearer("u-6")).json()["location"]["precise"] is False

    client.post(f"{url}/release", headers=bearer("u-5"))
    assert client.get(url, headers=bearer("u-5")).json()["location"]["precise"] is False


def test_rejected_report_is_a_404_for_everyone_but_the_competent_municipality(client, bearer):
    created = submit(client, bearer("u-1"))
    url = f"/v1/reports/{created['id']}"
    rejected = client.post(f"{url}/reject", json={"reason": "Duplicato"}, headers=comune(bearer))
    assert rejected.status_code == 200

    for headers in ({}, bearer("u-2"), bearer("u-1"), other_comune(bearer)):
        response = client.get(url, headers=headers)
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "report.not_found"
        assert "Sacchi" not in response.text  # nemmeno la descrizione

    seen = client.get(url, headers=comune(bearer))
    assert seen.status_code == 200
    assert seen.json()["status"] == "rejected"
    assert client.get(url, headers=bearer("a-1", "admin")).status_code == 200


def test_rejected_report_is_hidden_from_nearby_for_strangers(client, bearer):
    created = submit(client, bearer("u-1"))
    visible = submit(client, bearer("u-1"))
    client.post(
        f"/v1/reports/{created['id']}/reject", json={"reason": "No"}, headers=comune(bearer)
    )
    params = {"lat": LAT, "lon": LON, "radius_m": 2000}

    as_citizen = client.get("/v1/reports/nearby", params=params, headers=bearer("u-2"))
    as_comune = client.get("/v1/reports/nearby", params=params, headers=comune(bearer))

    assert [i["id"] for i in as_citizen.json()["items"]] == [visible["id"]]
    assert {i["id"] for i in as_comune.json()["items"]} == {created["id"], visible["id"]}


def test_nearby_is_ordered_by_recency_not_by_distance(client, bearer):
    far = client.post(
        "/v1/reports",
        data={"lat": str(LAT + 0.02), "lon": str(LON)},  # ~2,2 km
        files=[("photos", JPEG)],
        headers=bearer("u-1"),
    ).json()
    near = submit(client, bearer("u-1"))  # più vicina ma inviata dopo... stessa ora del clock

    items = client.get(
        "/v1/reports/nearby", params={"lat": LAT, "lon": LON, "radius_m": 5000}
    ).json()["items"]

    # Il clock di prova è fisso: a parità di data vale l'id decrescente, mai la distanza.
    assert [i["id"] for i in items] == sorted([far["id"], near["id"]], reverse=True)


# ── rate limit: identità e letture ─────────────────────────────────────────
def test_authenticated_rate_limit_follows_the_user_not_the_ip(signing_key, bearer):
    client = make_client(signing_key, rate_limit=2)
    elsewhere = TestClient(client.app, client=("203.0.113.7", 5000))
    headers = bearer("u-1")

    first = client.post("/v1/reports/x/confirm", headers=headers).status_code
    second = elsewhere.post("/v1/reports/x/confirm", headers=headers).status_code
    third = client.post("/v1/reports/x/confirm", headers=headers).status_code

    assert (first, second, third) == (404, 404, 429)


def test_anonymous_reads_are_limited_per_ip_and_users_have_their_own_bucket(signing_key, bearer):
    client = make_client(signing_key, read_limit=2)

    codes = [client.get("/v1/reports/x").status_code for _ in range(3)]

    assert codes == [404, 404, 429]
    assert client.get("/v1/reports/x", headers=bearer("u-1")).status_code == 404
    other_ip = TestClient(client.app, client=("203.0.113.8", 1))
    assert other_ip.get("/v1/reports/x").status_code == 404


def test_nearby_has_a_tighter_limit_than_other_reads(signing_key):
    client = make_client(signing_key, nearby_limit=1)
    params = {"lat": LAT, "lon": LON}

    assert client.get("/v1/reports/nearby", params=params).status_code == 200
    limited = client.get("/v1/reports/nearby", params=params)
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "rate_limit.exceeded"
    assert client.get("/v1/reports/x").status_code == 404  # le altre letture no
