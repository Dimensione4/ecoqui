"""Configurazione e composizione: dal file .env all'app, con la pipeline foto reale."""

from __future__ import annotations

import asyncio
import io

import pytest

pytest.importorskip("pydantic_settings")
pytest.importorskip("fastapi")
pytest.importorskip("multipart")
pytest.importorskip("jwt")
pytest.importorskip("PIL")

from fastapi.testclient import TestClient
from PIL import Image
from pydantic import ValidationError

from ecoqui.config.app_factory import create_app
from ecoqui.config.container import build_container
from ecoqui.config.settings import Settings
from integration_support import AUDIENCE, ISSUER

pytestmark = pytest.mark.integration


def settings(**overrides) -> Settings:
    # Nei test Overpass è sempre spento: nessuna chiamata di rete.
    overrides.setdefault("overpass_enabled", False)
    return Settings(_env_file=None, **overrides)


# ── impostazioni ───────────────────────────────────────────────────────────
def test_defaults_are_safe_for_development():
    s = settings()
    assert s.app_env == "dev"
    assert s.database_url is None and s.jwt_public_key is None
    assert s.max_upload_bytes == 8 * 1024 * 1024
    assert s.ai_provider == "stub"
    assert "*" not in s.cors_origins


def test_reads_prefixed_env_and_splits_cors_list(monkeypatch):
    monkeypatch.setenv("ECOQUI_CORS_ORIGINS", "https://a.example, https://b.example:8443")
    monkeypatch.setenv("ECOQUI_MAX_UPLOAD_BYTES", "1048576")
    s = settings()
    assert s.cors_origins == ["https://a.example", "https://b.example:8443"]
    assert s.max_upload_bytes == 1_048_576


def test_cors_accepts_json_array(monkeypatch):
    monkeypatch.setenv("ECOQUI_CORS_ORIGINS", '["https://a.example"]')
    assert settings().cors_origins == ["https://a.example"]


@pytest.mark.parametrize(
    "origin", ["*", "https://*.example.com", "https://a.example/path", "ftp://a"]
)
def test_cors_rejects_wildcards_and_malformed_origins(origin):
    with pytest.raises(ValidationError):
        settings(cors_origins=[origin])


def test_production_requires_database_key_and_real_classifier():
    with pytest.raises(ValidationError, match="ECOQUI_DATABASE_URL"):
        settings(app_env="prod", ai_provider="pydantic_ai")
    with pytest.raises(ValidationError, match="stub"):
        settings(
            app_env="prod",
            database_url="postgresql://u:p@db/ecoqui",
            jwt_public_key="PEM",
            jwt_issuer="https://auth.example",
            jwt_audience="ecoqui-api",
        )
    ok = settings(
        app_env="prod",
        database_url="postgresql://u:p@db/ecoqui",
        jwt_public_key="PEM",
        jwt_issuer="https://auth.example",
        jwt_audience="ecoqui-api",
        ai_provider="pydantic_ai",
    )
    assert ok.is_prod and ok.cors_origins == []
    assert "p@db" not in repr(ok)  # SecretStr: la password non finisce nei log


OIDC = {"oidc_issuer": "https://auth.example.test", "oidc_audience": "290000000000000001"}
PROD = {
    "app_env": "prod",
    "database_url": "postgresql://u:p@db/ecoqui",
    "ai_provider": "pydantic_ai",
}


def test_production_with_oidc_needs_no_static_key_nor_jwt_issuer():
    ok = settings(**PROD, **OIDC)
    assert ok.uses_oidc and not ok.has_static_key
    assert ok.oidc_jwks_url is None  # si ricava dalla discovery


def test_production_requires_oidc_or_a_static_key():
    with pytest.raises(ValidationError, match="ECOQUI_OIDC_ISSUER"):
        settings(**PROD)


def test_oidc_settings_are_validated():
    with pytest.raises(ValidationError, match="OIDC_AUDIENCE"):
        settings(oidc_issuer="https://auth.example.test")
    with pytest.raises(ValidationError, match="senza ECOQUI_OIDC_ISSUER"):
        settings(oidc_audience="x")
    with pytest.raises(ValidationError, match="senza ECOQUI_OIDC_ISSUER"):
        settings(oidc_jwks_url="https://auth.example.test/keys")
    with pytest.raises(ValidationError, match="non entrambi"):
        settings(**OIDC, jwt_public_key="PEM")
    with pytest.raises(ValidationError, match="URL"):
        settings(oidc_issuer="auth.example.test", oidc_audience="x")
    with pytest.raises(ValidationError, match="https"):
        settings(**PROD, oidc_issuer="http://auth.example.test", oidc_audience="x")
    with pytest.raises(ValidationError, match="https"):
        settings(**PROD, **OIDC, oidc_jwks_url="http://auth.example.test/keys")
    # in sviluppo http va bene (Zitadel in locale)
    assert settings(oidc_issuer="http://localhost:8080", oidc_audience="x").uses_oidc


def test_container_builds_the_oidc_verifier_without_touching_the_network(tmp_path):
    from ecoqui.adapters.inbound.http.oidc import OidcTokenVerifier

    container = build_container(settings(storage_dir=tmp_path, **OIDC))

    assert isinstance(container.http.verifier, OidcTokenVerifier)
    assert container.dev_private_key_pem is None  # niente chiave effimera con OIDC


def test_production_with_a_static_key_requires_explicit_issuer_and_audience():
    base = {
        "app_env": "prod",
        "database_url": "postgresql://u:p@db/ecoqui",
        "jwt_public_key": "PEM",
        "ai_provider": "pydantic_ai",
    }
    with pytest.raises(ValidationError, match="JWT_ISSUER"):
        settings(**base, jwt_audience="ecoqui-api")
    with pytest.raises(ValidationError, match="JWT_AUDIENCE"):
        settings(**base, jwt_issuer="https://auth.example")


def test_dev_cors_defaults_to_the_nextjs_frontend():
    assert settings().cors_origins == ["http://localhost:3000", "http://127.0.0.1:3000"]
    assert settings(app_env="test").cors_origins == []


def test_municipalities_default_to_bariano_and_can_be_configured(monkeypatch):
    default = settings().municipalities
    assert [m.code for m in default] == ["016018"]
    # Centro di Bariano e isola ecologica (Via IV Novembre) dentro il rettangolo.
    assert default[0].min_lat < 45.5170 < default[0].max_lat
    assert default[0].min_lon < 9.7000 < default[0].max_lon
    assert default[0].min_lat < 45.50613 < default[0].max_lat
    assert default[0].min_lon < 9.70098 < default[0].max_lon

    monkeypatch.setenv(
        "ECOQUI_MUNICIPALITIES",
        '[{"code":"016024","name":"Treviglio","min_lat":45.50,"min_lon":9.58,'
        '"max_lat":45.55,"max_lon":9.62}]',
    )
    assert [m.code for m in settings().municipalities] == ["016024"]


@pytest.mark.parametrize(
    "box",
    [
        {"code": "16018", "name": "X", "min_lat": 1, "min_lon": 1, "max_lat": 2, "max_lon": 2},
        {"code": "016018", "name": "X", "min_lat": 2, "min_lon": 1, "max_lat": 1, "max_lon": 2},
        {"code": "016018", "name": "X", "min_lat": 1, "min_lon": 1, "max_lat": 95, "max_lon": 2},
    ],
)
def test_invalid_municipality_boxes_are_rejected(box):
    with pytest.raises(ValidationError):
        settings(municipalities=[box])


# ── composizione ───────────────────────────────────────────────────────────
@pytest.fixture
def memory_app(tmp_path, signing_key):
    s = settings(
        app_env="test",
        storage_dir=tmp_path / "photos",
        jwt_public_key=signing_key.public_pem,
        jwt_issuer=ISSUER,
        jwt_audience=AUDIENCE,
    )
    return create_app(s)


def test_dev_without_jwt_key_generates_an_ephemeral_one(tmp_path, caplog):
    container = build_container(settings(storage_dir=tmp_path))
    assert container.dev_private_key_pem is not None
    assert "effimera" in caplog.text
    assert container.engine is None  # senza DATABASE_URL: repository in memoria


def test_end_to_end_with_real_photo_pipeline(memory_app, make_token):
    app = memory_app
    buffer = io.BytesIO()
    Image.new("RGB", (64, 48), (10, 120, 30)).save(buffer, format="JPEG")

    with TestClient(app) as client:  # esegue anche il lifespan
        created = client.post(
            "/v1/reports",
            data={"lat": "45.5170", "lon": "9.7000", "description": "Sacchi"},
            files=[("photos", ("x.jpg", buffer.getvalue(), "image/jpeg"))],
            headers={"Authorization": f"Bearer {make_token('u-1')}"},
        )
        assert created.status_code == 201, created.text
        photo = client.get(created.json()["photo_urls"][0])

    # Il resolver è collegato: il punto è dentro Bariano, quindi il suo operatore vede l'esatto.
    operator = {
        "Authorization": f"Bearer {make_token('m-1', 'municipality', municipality_code='016018')}"
    }
    stranger = {
        "Authorization": f"Bearer {make_token('m-2', 'municipality', municipality_code='016999')}"
    }
    with TestClient(app) as client:
        report_url = f"/v1/reports/{created.json()['id']}"
        assert client.get(report_url, headers=operator).json()["location"]["precise"] is True
        assert client.get(report_url, headers=stranger).json()["location"]["precise"] is False

    assert photo.status_code == 200
    assert photo.headers["content-type"] == "image/webp"
    assert photo.content[:4] == b"RIFF"


# ── centri di raccolta ─────────────────────────────────────────────────────
def test_overpass_settings_defaults_and_validation(monkeypatch):
    s = Settings(_env_file=None)
    assert s.overpass_enabled is True
    assert s.overpass_url == "https://overpass-api.de/api/interpreter"
    assert s.overpass_timeout_s == 10

    monkeypatch.setenv("ECOQUI_OVERPASS_ENABLED", "false")
    monkeypatch.setenv("ECOQUI_OVERPASS_URL", "https://overpass.example/api/interpreter")
    s = Settings(_env_file=None)
    assert s.overpass_enabled is False
    assert s.overpass_url == "https://overpass.example/api/interpreter"

    with pytest.raises(ValidationError):
        Settings(_env_file=None, overpass_url="ftp://overpass.example")
    with pytest.raises(ValidationError):
        Settings(_env_file=None, overpass_timeout_s=0)


def test_container_without_overpass_serves_the_registry_only(tmp_path, signing_key):
    container = build_container(
        settings(
            app_env="test",
            storage_dir=tmp_path,
            jwt_public_key=signing_key.public_pem,
            jwt_issuer=ISSUER,
            jwt_audience=AUDIENCE,
        )
    )
    assert container.http_client is None  # nessun client di rete

    with TestClient(create_app(container=container)) as client:
        body = client.get("/v1/collection-centres", params={"lat": 45.50613, "lon": 9.70098}).json()

    # Senza OpenStreetMap il Comune arriva dai rettangoli locali (Bariano per default).
    assert body["municipality"] == {"code": "016018", "name": "Bariano"}
    assert [c["id"] for c in body["centres"]] == ["bariano-isola-ecologica"]


def test_container_with_overpass_builds_a_client_and_closes_it(tmp_path, signing_key):
    container = build_container(
        settings(
            app_env="test",
            overpass_enabled=True,
            storage_dir=tmp_path,
            jwt_public_key=signing_key.public_pem,
            jwt_issuer=ISSUER,
            jwt_audience=AUDIENCE,
        )
    )
    http_client = container.http_client
    assert http_client is not None
    assert http_client.headers["User-Agent"].startswith("Ecoqui/1.0")

    asyncio.run(container.aclose())
    assert http_client.is_closed
