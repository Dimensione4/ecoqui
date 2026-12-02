"""Factory dell'app. Avvio: `uvicorn ecoqui.config.app_factory:create_app --factory`."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from ecoqui.adapters.inbound.http.app import build_app
from ecoqui.config.container import Container, build_container
from ecoqui.config.settings import Settings


def create_app(settings: Settings | None = None, *, container: Container | None = None) -> FastAPI:
    """Crea l'app FastAPI. Senza argomenti legge la configurazione dall'ambiente."""
    resolved = settings or (container.settings if container else Settings())
    composed = container or build_container(resolved)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        await composed.aclose()

    return build_app(composed.http, composed.http_options, lifespan=lifespan)
