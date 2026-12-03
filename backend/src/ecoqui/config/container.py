"""Container: l'unico punto in cui gli adapter vengono scelti e composti con l'applicazione."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import TYPE_CHECKING

from ecoqui.adapters.inbound.http.app import HttpOptions
from ecoqui.adapters.inbound.http.auth import JwtVerifier, TokenVerifier
from ecoqui.adapters.inbound.http.deps import HttpDependencies
from ecoqui.adapters.inbound.http.oidc import JwksKeyProvider, OidcTokenVerifier
from ecoqui.adapters.inbound.http.rate_limit import InMemoryRateLimiter
from ecoqui.adapters.outbound.ai.disabled import DisabledClassifier
from ecoqui.adapters.outbound.disposal.overpass import (
    DEFAULT_OVERPASS_MIRRORS,
    OverpassCentreSource,
    OverpassClient,
    OverpassMunicipalityLocator,
    build_http_client,
)
from ecoqui.adapters.outbound.disposal.registry import RegistryCentreSource
from ecoqui.adapters.outbound.environment import NullEnvironment
from ecoqui.adapters.outbound.municipality import (
    AreaMunicipalityLocator,
    BoundingBoxMunicipalityResolver,
    ChainedMunicipalityLocator,
    MunicipalityArea,
)
from ecoqui.adapters.outbound.storage.local_photos import LocalPhotoStorage
from ecoqui.adapters.outbound.system import LoggingEventPublisher, SystemClock, UuidIdGenerator
from ecoqui.application.fakes import (
    InMemoryProfileRepository,
    InMemoryReportRepository,
    StubClassifier,
)
from ecoqui.application.ports import (
    Clock,
    CollectionCentreSource,
    MunicipalityLocator,
    ProfileRepository,
    ReportRepository,
    WasteClassifier,
)
from ecoqui.application.use_cases.centres import CollectionCentreService, CompositeCentreSource
from ecoqui.application.use_cases.profiles import ProfileService
from ecoqui.application.use_cases.reports import ReportService
from ecoqui.config.settings import MIB, Settings
from ecoqui.domain.reports.report import MAX_PHOTOS

if TYPE_CHECKING:
    import httpx
    from sqlalchemy.ext.asyncio import AsyncEngine

logger = logging.getLogger(__name__)

MULTIPART_OVERHEAD_BYTES = MIB  # campi del form e delimitatori, oltre alle foto


@dataclass(slots=True)
class Container:
    settings: Settings
    http: HttpDependencies
    http_options: HttpOptions
    engine: AsyncEngine | None = None
    http_client: httpx.AsyncClient | None = None  # verso Overpass, se attivo
    # Solo dev/test, e solo se non è configurata alcuna chiave: permette di firmare token
    # in locale. Resta in memoria, non viene mai scritta né loggata.
    dev_private_key_pem: str | None = None

    async def aclose(self) -> None:
        if self.http_client is not None:
            await self.http_client.aclose()
        if self.engine is not None:
            await self.engine.dispose()


def build_container(settings: Settings) -> Container:
    reports, profiles, engine = _build_repository(settings)
    verifier, dev_private_key = _build_verifier(settings)
    clock = SystemClock()
    centres, http_client = _build_centres(settings, clock)

    service = ReportService(
        reports=reports,
        photos=LocalPhotoStorage(settings.storage_dir, max_bytes=settings.max_upload_bytes),
        classifier=_build_classifier(settings),
        environment=NullEnvironment(),
        events=LoggingEventPublisher(),
        clock=clock,
        ids=UuidIdGenerator(),
        municipalities=BoundingBoxMunicipalityResolver(
            [MunicipalityArea(**box.model_dump()) for box in settings.municipalities]
        ),
    )
    http = HttpDependencies(
        service=service,
        photos=service.photos,
        centres=centres,
        profiles=ProfileService(profiles=profiles, clock=clock),
        verifier=verifier,
        rate_limiter=InMemoryRateLimiter(limit=settings.rate_limit_per_minute),
        max_upload_bytes=settings.max_upload_bytes,
        rate_limit_per_minute=settings.rate_limit_per_minute,
        rate_limit_read_per_minute=settings.rate_limit_read_per_minute,
        rate_limit_nearby_per_minute=settings.rate_limit_nearby_per_minute,
    )
    options = HttpOptions(
        cors_origins=tuple(settings.cors_origins),
        max_request_bytes=settings.max_upload_bytes * MAX_PHOTOS + MULTIPART_OVERHEAD_BYTES,
        docs_enabled=not settings.is_prod,
        hsts_enabled=settings.is_prod,
    )
    return Container(
        settings=settings,
        http=http,
        http_options=options,
        engine=engine,
        http_client=http_client,
        dev_private_key_pem=dev_private_key,
    )


def _build_centres(
    settings: Settings, clock: Clock
) -> tuple[CollectionCentreService, httpx.AsyncClient | None]:
    """Registro curato sempre; OpenStreetMap (Overpass) solo se `overpass_enabled`."""
    sources: list[CollectionCentreSource] = [RegistryCentreSource()]
    # Ripiego sempre disponibile: i rettangoli dei Comuni configurati (es. Bariano).
    areas = AreaMunicipalityLocator(
        [MunicipalityArea(**box.model_dump()) for box in settings.municipalities]
    )
    locator: MunicipalityLocator = areas
    http_client = None
    if settings.overpass_enabled:
        http_client = build_http_client(settings.overpass_timeout_s)
        overpass = OverpassClient(http_client, (settings.overpass_url, *DEFAULT_OVERPASS_MIRRORS))
        sources.append(OverpassCentreSource(overpass))
        locator = ChainedMunicipalityLocator([OverpassMunicipalityLocator(overpass), areas])
    else:
        logger.warning("Overpass disattivato: solo i centri del registro, Comune non rilevato")
    service = CollectionCentreService(
        source=CompositeCentreSource(sources), locator=locator, clock=clock
    )
    return service, http_client


def _build_repository(
    settings: Settings,
) -> tuple[ReportRepository, ProfileRepository, AsyncEngine | None]:
    if settings.database_url is None:
        logger.warning("ECOQUI_DATABASE_URL non impostata: repository in memoria, dati volatili")
        return InMemoryReportRepository(), InMemoryProfileRepository(), None

    # Import pigro: SQLAlchemy serve solo se c'è davvero un database.
    from ecoqui.adapters.outbound.persistence.profiles import SqlProfileRepository  # noqa: PLC0415
    from ecoqui.adapters.outbound.persistence.repository import SqlReportRepository  # noqa: PLC0415
    from ecoqui.adapters.outbound.persistence.session import (  # noqa: PLC0415
        create_engine,
        create_session_factory,
    )

    engine = create_engine(settings.database_url.get_secret_value())
    factory = create_session_factory(engine)
    return SqlReportRepository(factory), SqlProfileRepository(factory), engine


def _build_classifier(settings: Settings) -> WasteClassifier:
    if settings.ai_provider == "pydantic_ai":
        from ecoqui.adapters.outbound.ai.pydantic_ai_classifier import (  # noqa: PLC0415
            PydanticAiClassifier,
        )

        return PydanticAiClassifier(model=settings.ai_model, timeout_s=settings.ai_timeout_s)
    if settings.ai_provider == "disabled":
        logger.warning("Classificatore AI disattivato: le segnalazioni vanno in revisione umana")
        return DisabledClassifier()
    logger.warning("Classificatore STUB attivo: le classificazioni sono finte (solo sviluppo)")
    return StubClassifier()


def _build_verifier(settings: Settings) -> tuple[TokenVerifier, str | None]:
    """Verificatore dei token: OIDC (produzione) oppure chiave statica (sviluppo e test)."""
    if settings.oidc_issuer is not None and settings.oidc_audience is not None:
        keys = JwksKeyProvider(issuer=settings.oidc_issuer, jwks_url=settings.oidc_jwks_url)
        return (
            OidcTokenVerifier(
                issuer=settings.oidc_issuer, audience=settings.oidc_audience, keys=keys
            ),
            None,
        )
    public_key, dev_private_key = _resolve_jwt_key(settings)
    verifier = JwtVerifier(
        public_key=public_key, issuer=settings.jwt_issuer, audience=settings.jwt_audience
    )
    return verifier, dev_private_key


def _resolve_jwt_key(settings: Settings) -> tuple[str, str | None]:
    """Chiave pubblica per verificare i JWT; in dev senza configurazione ne crea una effimera."""
    configured = settings.load_jwt_public_key()
    if configured:
        return configured, None

    from cryptography.hazmat.primitives import serialization  # noqa: PLC0415
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey  # noqa: PLC0415

    logger.warning(
        "Nessuna chiave JWT configurata: ne genero una effimera (solo sviluppo). "
        "Nessun token esterno sarà accettato; imposta ECOQUI_JWT_PUBLIC_KEY."
    )
    private = Ed25519PrivateKey.generate()
    public_pem = private.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    private_pem = private.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    return public_pem.decode(), private_pem.decode()
