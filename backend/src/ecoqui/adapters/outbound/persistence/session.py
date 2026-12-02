"""Creazione di engine e sessioni asincrone (SQLAlchemy 2.0 + asyncpg)."""

from __future__ import annotations

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)


def normalize_async_url(url: str) -> str:
    """Accetta anche `postgresql://...` (formato dei provider) e lo porta ad asyncpg."""
    parsed = make_url(url)
    if parsed.drivername in ("postgresql", "postgres"):
        parsed = parsed.set(drivername="postgresql+asyncpg")
    return parsed.render_as_string(hide_password=False)


def create_engine(database_url: str) -> AsyncEngine:
    return create_async_engine(
        normalize_async_url(database_url),
        pool_pre_ping=True,  # scarta connessioni cadute (riavvio DB, timeout del proxy)
        pool_size=10,
        max_overflow=10,
    )


def create_session_factory(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(engine, expire_on_commit=False)
