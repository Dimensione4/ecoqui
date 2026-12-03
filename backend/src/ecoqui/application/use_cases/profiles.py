"""Profilo pubblico di chi segnala: lettura, modifica e ricerca in blocco."""

from __future__ import annotations

from collections.abc import Collection
from dataclasses import dataclass

from ecoqui.application.ports import Clock, ProfileRepository
from ecoqui.domain.profiles.profile import Avatar, PublicProfile


@dataclass(slots=True)
class ProfileService:
    profiles: ProfileRepository
    clock: Clock

    async def get(self, user_id: str) -> PublicProfile:
        """Il profilo dell'utente; se non l'ha mai impostato, quello predefinito."""
        found = await self.profiles.get_many([user_id])
        return found.get(user_id) or PublicProfile(user_id=user_id)

    async def update(
        self, *, user_id: str, display_name: str | None, avatar: Avatar
    ) -> PublicProfile:
        profile = PublicProfile(user_id=user_id, display_name=display_name, avatar=avatar)
        await self.profiles.save(profile, now=self.clock.now())
        return profile

    async def for_users(self, user_ids: Collection[str]) -> dict[str, PublicProfile]:
        """Profili in blocco (una sola lettura), per le liste di segnalazioni."""
        if not user_ids:
            return {}
        return await self.profiles.get_many(set(user_ids))
