"""Repository dei profili pubblici su PostgreSQL."""

from __future__ import annotations

from collections.abc import Collection
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from ecoqui.adapters.outbound.persistence.models import ProfileRow
from ecoqui.domain.profiles.profile import Avatar, PublicProfile


class SqlProfileRepository:
    """Implementa la porta `ProfileRepository`. Query parametrizzate, una per operazione."""

    def __init__(self, session_factory: async_sessionmaker[AsyncSession]) -> None:
        self._session_factory = session_factory

    async def get_many(self, user_ids: Collection[str]) -> dict[str, PublicProfile]:
        if not user_ids:
            return {}
        statement = select(ProfileRow).where(ProfileRow.user_id.in_(list(user_ids)))
        async with self._session_factory() as session:
            rows = (await session.execute(statement)).scalars().all()
        return {
            row.user_id: PublicProfile(
                user_id=row.user_id, display_name=row.display_name, avatar=Avatar(row.avatar)
            )
            for row in rows
        }

    async def save(self, profile: PublicProfile, *, now: datetime) -> None:
        values = {
            "display_name": profile.display_name,
            "avatar": profile.avatar.value,
            "updated_at": now,
        }
        statement = (
            insert(ProfileRow)
            .values(user_id=profile.user_id, **values)
            .on_conflict_do_update(index_elements=[ProfileRow.user_id], set_=values)
        )
        async with self._session_factory() as session, session.begin():
            await session.execute(statement)
