"""Composizione dell'app FastAPI a partire da dipendenze già costruite.

La factory pubblica `create_app(settings)` sta in `ecoqui.config.app_factory`: legge la
configurazione e assembla gli adapter. Qui non si importa `config` (le dipendenze vanno
verso il basso: config -> adapters -> application -> domain).
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from ecoqui.adapters.inbound.http.deps import HttpDependencies
from ecoqui.adapters.inbound.http.errors import register_error_handlers
from ecoqui.adapters.inbound.http.middleware import (
    BodySizeLimitMiddleware,
    SecurityHeadersMiddleware,
)
from ecoqui.adapters.inbound.http.routers import centres, photos, profiles, reports

API_VERSION = "0.1.0"
CORS_METHODS = ["GET", "POST", "OPTIONS"]
CORS_HEADERS = ["Authorization", "Content-Type"]


@dataclass(frozen=True, slots=True)
class HttpOptions:
    cors_origins: Sequence[str]
    max_request_bytes: int
    docs_enabled: bool
    hsts_enabled: bool


def build_app(
    deps: HttpDependencies,
    options: HttpOptions,
    *,
    lifespan: Callable[[FastAPI], AbstractAsyncContextManager[Any]] | None = None,
) -> FastAPI:
    if "*" in options.cors_origins:
        raise ValueError("CORS: l'origine '*' non è ammessa, elencare le origini esplicitamente")

    app = FastAPI(
        title="Ecoqui API",
        version=API_VERSION,
        description="Segnalazione, classificazione e pulizia dei rifiuti abbandonati.",
        docs_url="/docs" if options.docs_enabled else None,
        redoc_url="/redoc" if options.docs_enabled else None,
        openapi_url="/openapi.json" if options.docs_enabled else None,
        lifespan=lifespan,
    )
    app.state.deps = deps

    # Ordine: l'ultimo aggiunto è il più esterno. Fuori gli header di sicurezza (valgono anche
    # per CORS e per i 413), poi CORS, poi il limite del body.
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=options.max_request_bytes)
    if options.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=list(options.cors_origins),
            # L'autenticazione usa l'header Authorization, non cookie: niente credenziali CORS.
            allow_credentials=False,
            allow_methods=CORS_METHODS,
            allow_headers=CORS_HEADERS,
            expose_headers=["Location", "Retry-After"],
            max_age=600,
        )
    app.add_middleware(
        SecurityHeadersMiddleware,
        hsts=options.hsts_enabled,
        docs_enabled=options.docs_enabled,
    )

    register_error_handlers(app)
    app.include_router(reports.router)
    app.include_router(photos.router)
    app.include_router(centres.router)
    app.include_router(profiles.router)

    @app.get("/healthz", tags=["servizio"], include_in_schema=False)
    async def healthz() -> dict[str, str]:
        """Liveness: il processo risponde. Non interroga il database."""
        return {"status": "ok"}

    return app
