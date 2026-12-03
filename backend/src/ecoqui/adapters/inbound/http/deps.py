"""Dipendenze FastAPI: contenitore, autenticazione, rate limiting."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ecoqui.adapters.inbound.http.auth import (
    AuthenticationError,
    AuthServiceUnavailable,
    TokenVerifier,
)
from ecoqui.adapters.inbound.http.errors import ApiError
from ecoqui.adapters.inbound.http.rate_limit import RateLimiter, client_identity
from ecoqui.application.ports import PhotoStorage
from ecoqui.application.use_cases.centres import CollectionCentreService
from ecoqui.application.use_cases.profiles import ProfileService
from ecoqui.application.use_cases.reports import ReportService
from ecoqui.domain.reports.actor import Actor

_bearer = HTTPBearer(auto_error=False, description="JWT firmato (EdDSA o ES256)")

# Le fotografie si caricano a raffica quando si apre una mappa: limite più largo delle API.
PHOTO_LIMIT_MULTIPLIER = 4


@dataclass(frozen=True, slots=True)
class HttpDependencies:
    """Tutto ciò che l'adapter HTTP riceve già composto da `config.container`."""

    service: ReportService
    photos: PhotoStorage
    centres: CollectionCentreService
    profiles: ProfileService
    verifier: TokenVerifier
    rate_limiter: RateLimiter
    max_upload_bytes: int
    rate_limit_per_minute: int
    rate_limit_read_per_minute: int
    rate_limit_nearby_per_minute: int


def get_deps(request: Request) -> HttpDependencies:
    deps: HttpDependencies = request.app.state.deps
    return deps


Deps = Annotated[HttpDependencies, Depends(get_deps)]
Credentials = Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]


def _unauthorized(code: str, message: str) -> ApiError:
    return ApiError(401, code, message, headers={"WWW-Authenticate": "Bearer"})


async def optional_actor(credentials: Credentials, deps: Deps) -> Actor | None:
    """Lettura pubblica: senza token si è anonimi; un token presente ma invalido è un errore."""
    if credentials is None:
        return None
    try:
        return await deps.verifier.verify(credentials.credentials)
    except AuthenticationError as exc:
        message = exc.public_message or "Token non valido o scaduto"
        raise _unauthorized(exc.code, message) from exc
    except AuthServiceUnavailable as exc:
        # Non è colpa del client e non è un 401: il provider di identità non risponde.
        raise ApiError(
            503, "auth.unavailable", "Servizio di autenticazione non disponibile"
        ) from exc


async def current_actor(actor: Annotated[Actor | None, Depends(optional_actor)]) -> Actor:
    if actor is None:
        raise _unauthorized("auth.required", "Autenticazione richiesta")
    return actor


def _identity(request: Request, actor: Actor | None) -> str:
    """Chi conta per il rate limit: l'utente autenticato (qualunque IP usi), altrimenti l'IP.

    L'IP è quello visto da uvicorn: dietro un reverse proxy va abilitato `--proxy-headers`
    con `--forwarded-allow-ips` limitato al proxy, altrimenti X-Forwarded-For sarebbe falsificabile.
    """
    if actor is not None:
        return f"user:{actor.user_id}"
    return client_identity(request.client.host if request.client else None)


async def _enforce(deps: HttpDependencies, scope: str, identity: str, limit: int) -> None:
    decision = await deps.rate_limiter.check(f"{scope}|{identity}", limit=limit)
    if not decision.allowed:
        raise ApiError(
            429,
            "rate_limit.exceeded",
            "Troppe richieste, riprova tra poco",
            headers={"Retry-After": str(decision.retry_after_s)},
        )


async def enforce_write_limit(
    request: Request, actor: Annotated[Actor, Depends(current_actor)], deps: Deps
) -> None:
    """Scritture (POST): limite per utente autenticato."""
    await _enforce(deps, "write", _identity(request, actor), deps.rate_limit_per_minute)


async def enforce_read_limit(
    request: Request, actor: Annotated[Actor | None, Depends(optional_actor)], deps: Deps
) -> None:
    """Letture: generose, per utente o per IP se anonimo."""
    await _enforce(deps, "read", _identity(request, actor), deps.rate_limit_read_per_minute)


async def enforce_nearby_limit(
    request: Request, actor: Annotated[Actor | None, Depends(optional_actor)], deps: Deps
) -> None:
    """Ricerca per zona: più stretta, perché è la lettura più costosa e più sensibile."""
    await _enforce(deps, "nearby", _identity(request, actor), deps.rate_limit_nearby_per_minute)


async def enforce_photo_limit(
    request: Request, actor: Annotated[Actor | None, Depends(optional_actor)], deps: Deps
) -> None:
    limit = deps.rate_limit_read_per_minute * PHOTO_LIMIT_MULTIPLIER
    await _enforce(deps, "photo", _identity(request, actor), limit)
