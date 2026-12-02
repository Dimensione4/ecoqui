"""Configurazione dell'applicazione, letta dalle variabili d'ambiente `ECOQUI_*`.

Nessun segreto ha un valore di default nel codice: in produzione database e chiave JWT sono
obbligatori e l'avvio fallisce se mancano.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import BaseModel, Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

MIB = 1024 * 1024
_ORIGIN_RE = re.compile(r"^https?://[A-Za-z0-9.\-]+(:\d{1,5})?$")
_DEV_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"]  # frontend Next.js


class MunicipalityBox(BaseModel):
    """Un Comune servito, approssimato con un rettangolo (`BoundingBoxMunicipalityResolver`)."""

    code: str = Field(pattern=r"^\d{6}$", description="Codice ISTAT, 6 cifre")
    name: str = Field(min_length=1, max_length=100)
    min_lat: float = Field(ge=-90, le=90)
    min_lon: float = Field(ge=-180, le=180)
    max_lat: float = Field(ge=-90, le=90)
    max_lon: float = Field(ge=-180, le=180)

    @model_validator(mode="after")
    def _ordered(self) -> Self:
        if not (self.min_lat < self.max_lat and self.min_lon < self.max_lon):
            raise ValueError("bbox: i minimi devono essere minori dei massimi")
        return self


def _default_municipalities() -> list[MunicipalityBox]:
    return [
        MunicipalityBox(
            code="016018",
            name="Bariano",
            min_lat=45.500,
            min_lon=9.620,
            max_lat=45.525,
            max_lon=9.655,
        )
    ]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="ECOQUI_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: Literal["dev", "test", "prod"] = "dev"

    # ── persistenza ────────────────────────────────────────────────────────
    # Senza URL si usano i repository in memoria (solo dev/test): i dati si perdono al riavvio.
    database_url: SecretStr | None = None

    # ── autenticazione ─────────────────────────────────────────────────────
    # L'API *verifica* i token firmati da un identity provider: serve solo la chiave pubblica
    # (PEM, Ed25519 o P-256), passata in chiaro oppure come percorso di file.
    jwt_public_key: str | None = None
    jwt_public_key_file: Path | None = None
    jwt_issuer: str = "ecoqui"
    jwt_audience: str = "ecoqui-api"

    # ── HTTP ───────────────────────────────────────────────────────────────
    # Elenco esplicito di origini; separate da virgola o come array JSON. Mai "*".
    cors_origins: Annotated[list[str], NoDecode] = Field(default_factory=list)
    rate_limit_per_minute: int = Field(default=30, ge=1, le=10_000)  # scritture, per utente
    rate_limit_read_per_minute: int = Field(default=120, ge=1, le=100_000)  # letture
    rate_limit_nearby_per_minute: int = Field(default=30, ge=1, le=10_000)  # ricerca per zona

    # ── territorio ─────────────────────────────────────────────────────────
    # Array JSON: ECOQUI_MUNICIPALITIES='[{"code":"016018","name":"Bariano","min_lat":...}]'
    municipalities: list[MunicipalityBox] = Field(default_factory=_default_municipalities)

    # ── foto ───────────────────────────────────────────────────────────────
    storage_dir: Path = Path("var/photos")
    max_upload_bytes: int = Field(default=8 * MIB, ge=1024, le=64 * MIB)

    # ── intelligenza artificiale ───────────────────────────────────────────
    ai_provider: Literal["stub", "pydantic_ai"] = "stub"
    ai_model: str = "google-gla:gemini-flash-lite-latest"
    ai_timeout_s: float = Field(default=20.0, gt=0, le=120)

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            text = value.strip()
            if text.startswith("["):
                return json.loads(text)  # array JSON (con NoDecode non lo fa pydantic-settings)
            return [part.strip() for part in text.split(",") if part.strip()]
        return value

    @field_validator("cors_origins")
    @classmethod
    def _origins_must_be_explicit(cls, origins: list[str]) -> list[str]:
        for origin in origins:
            if not _ORIGIN_RE.fullmatch(origin):
                raise ValueError(
                    f"Origine CORS non valida: {origin!r} "
                    "(serve schema://host[:porta], senza wildcard né percorso)"
                )
        return origins

    @model_validator(mode="after")
    def _apply_environment_rules(self) -> Self:
        if self.app_env == "dev" and "cors_origins" not in self.model_fields_set:
            self.cors_origins = list(_DEV_ORIGINS)
        if self.app_env == "prod":
            missing = []
            if self.database_url is None:
                missing.append("ECOQUI_DATABASE_URL")
            if self.jwt_public_key is None and self.jwt_public_key_file is None:
                missing.append("ECOQUI_JWT_PUBLIC_KEY o ECOQUI_JWT_PUBLIC_KEY_FILE")
            if missing:
                raise ValueError("In produzione sono obbligatori: " + ", ".join(missing))
            for name in ("jwt_issuer", "jwt_audience"):
                if name not in self.model_fields_set:
                    raise ValueError(
                        f"In produzione ECOQUI_{name.upper()} va impostata esplicitamente"
                    )
            if self.ai_provider == "stub":
                raise ValueError(
                    "In produzione ECOQUI_AI_PROVIDER non può essere 'stub': "
                    "classificherebbe tutto come plastica"
                )
        return self

    @property
    def is_prod(self) -> bool:
        return self.app_env == "prod"

    def load_jwt_public_key(self) -> str | None:
        """Restituisce il PEM configurato, oppure None se non c'è (ammesso solo fuori da prod)."""
        if self.jwt_public_key_file is not None:
            return self.jwt_public_key_file.read_text(encoding="utf-8")
        return self.jwt_public_key
