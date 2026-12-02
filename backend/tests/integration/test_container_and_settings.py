"""Configurazione e composizione: dal file .env all'app, con la pipeline foto reale."""

from __future__ import annotations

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
        )
    ok = settings(
        app_env="prod",
        database_url="postgresql://u:p@db/ecoqui",
        jwt_public_key="PEM",
        ai_provider="pydantic_ai",
    )
    assert ok.is_prod and ok.cors_origins == []
    assert "p@db" not in repr(ok)  # SecretStr: la password non finisce nei log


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
            data={"lat": "45.5126", "lon": "9.6366", "description": "Sacchi"},
            files=[("photos", ("x.jpg", buffer.getvalue(), "image/jpeg"))],
            headers={"Authorization": f"Bearer {make_token('u-1')}"},
        )
        assert created.status_code == 201, created.text
        photo = client.get(created.json()["photo_urls"][0])

    assert photo.status_code == 200
    assert photo.headers["content-type"] == "image/webp"
    assert photo.content[:4] == b"RIFF"
