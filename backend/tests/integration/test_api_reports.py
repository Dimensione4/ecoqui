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
from ecoqui.adapters.inbound.http.auth import JwtVerifier
from ecoqui.adapters.inbound.http.deps import HttpDependencies
from ecoqui.adapters.inbound.http.rate_limit import InMemoryRateLimiter
from ecoqui.application.fakes import (
    FixedClock,
    InMemoryPhotoStorage,
    InMemoryReportRepository,
    RecordingPublisher,
    SequentialIds,
    StaticEnvironment,
    StubClassifier,
)
from ecoqui.application.ports import ConcurrencyError
from ecoqui.application.use_cases.reports import ReportService
from ecoqui.domain.reports.waste import Classification, Packaging, Volume, WasteCategory

from integration_support import AUDIENCE, ISSUER, SigningKey, generate_ed25519

pytestmark = pytest.mark.integration

LAT, LON = 45.6504, 9.7872  # coordinate "esatte" di prova
JPEG = ("foto.jpg", b"\xff\xd8\xff-finto", "image/jpeg")


class FailingSaveRepository(InMemoryReportRepository):
    async def save(self, report):  # simula chi ha scritto prima di noi
        raise ConcurrencyError(report.id)


def make_client(
    signing_key: SigningKey,
    *,
    repo: InMemoryReportRepository | None = None,
    classifier: StubClassifier | None = None,
    rate_limit: int = 1000,
    max_request_bytes: int = 5_000_000,
    cors_origins: tuple[str, ...] = (),
    prod: bool = False,
) -> TestClient:
    service = ReportService(
        reports=repo or InMemoryReportRepository(),
        photos=InMemoryPhotoStorage(),
        classifier=classifier or StubClassifier(),
        environment=StaticEnvironment(),
        events=RecordingPublisher(),
        clock=FixedClock(),
        ids=SequentialIds(),
    )
    deps = HttpDependencies(
        service=service,
        photos=service.photos,
        verifier=JwtVerifier(signing_key.public_pem, issuer=ISSUER, audience=AUDIENCE),
        rate_limiter=InMemoryRateLimiter(limit=rate_limit),
        max_upload_bytes=1_000_000,
        rate_limit_per_minute=rate_limit,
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
    response = client.post(
        "/v1/reports", data={"lat": "45", "lon": "9"}, files=[("photos", JPEG)]
    )
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "auth.required"
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_submit_returns_coarse_location_and_hides_reporter_from_citizens(client, bearer):
    created = submit(client, bearer("u-1"))

    assert created["status"] == "submitted"
    assert created["location"] == {"lat": 45.65, "lon": 9.787, "precise": False}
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
    assert anonymous["location"] == {"lat": 45.65, "lon": 9.787, "precise": False}
    assert anonymous["reporter_id"] is None


def test_municipality_sees_exact_location_and_reporter(client, bearer):
    created = submit(client, bearer("u-1"))

    seen = client.get(
        f"/v1/reports/{created['id']}", headers=bearer("m-1", "municipality")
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

    cleaned = client.post(
        f"{url}/cleaned", files={"photo": JPEG}, headers=bearer("u-5")
    ).json()
    assert cleaned["status"] == "cleaned"
    assert cleaned["after_photo_url"]

    by_citizen = client.post(f"{url}/close", headers=bearer("u-5"))
    assert by_citizen.status_code == 409
    assert by_citizen.json()["error"]["code"] == "report.authority_only"

    closed = client.post(f"{url}/close", headers=bearer("m-1", "municipality")).json()
    assert closed["status"] == "closed"
    assert closed["assignee_id"] == "u-5"


def test_reject_is_for_the_municipality_only(client, bearer):
    created = submit(client, bearer("u-1"))
    url = f"/v1/reports/{created['id']}/reject"

    denied = client.post(url, json={"reason": "no"}, headers=bearer("u-2"))
    assert denied.status_code == 409

    empty = client.post(url, json={"reason": ""}, headers=bearer("m-1", "municipality"))
    assert empty.status_code == 422

    ok = client.post(url, json={"reason": "Duplicato"}, headers=bearer("m-1", "municipality"))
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
    client.post(f"{url}/confirm", headers=bearer("m-1", "municipality"))  # il Comune verifica

    response = client.post(f"{url}/take-charge", headers=bearer("u-2"))

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "report.hazardous"
    assert created["advice"]["destination"] == "do_not_touch"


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
    assert "immutable" in response.headers["cache-control"]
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

    client = TestClient(
        make_client(signing_key, repo=Boom()).app, raise_server_exceptions=False
    )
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
        "expired", "issuer", "audience", "other_key", "no_exp",
        "bad_role", "alg_none", "hs256", "junk",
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
        headers={**bearer("m-1", "municipality"), "Content-Type": "application/json"},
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
