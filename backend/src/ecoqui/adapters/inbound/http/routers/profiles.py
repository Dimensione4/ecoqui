"""Endpoint `/v1/me/profile`: la "firma" pubblica di chi è autenticato."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from ecoqui.adapters.inbound.http.deps import Deps, current_actor, enforce_write_limit
from ecoqui.adapters.inbound.http.schemas import ProfileIn, ProfileOut
from ecoqui.domain.profiles.profile import PublicProfile
from ecoqui.domain.reports.actor import Actor

router = APIRouter(prefix="/v1/me/profile", tags=["profilo"])

CurrentActor = Annotated[Actor, Depends(current_actor)]
_LIMIT = [Depends(enforce_write_limit)]


def _out(profile: PublicProfile) -> ProfileOut:
    return ProfileOut(display_name=profile.display_name, avatar=profile.avatar)


@router.get("", response_model=ProfileOut, dependencies=_LIMIT)
async def get_my_profile(actor: CurrentActor, deps: Deps) -> ProfileOut:
    """Il tuo profilo pubblico; se non l'hai mai impostato, quello predefinito."""
    return _out(await deps.profiles.get(actor.user_id))


@router.put("", response_model=ProfileOut, dependencies=_LIMIT)
async def put_my_profile(body: ProfileIn, actor: CurrentActor, deps: Deps) -> ProfileOut:
    """Imposta nome (facoltativo, 2-30 caratteri, niente link) e avatar."""
    profile = await deps.profiles.update(
        user_id=actor.user_id, display_name=body.display_name, avatar=body.avatar
    )
    return _out(profile)
