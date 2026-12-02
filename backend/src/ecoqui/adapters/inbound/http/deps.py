"""Dipendenze FastAPI: contenitore, autenticazione, rate limiting."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ecoqui.adapters.inbound.http.auth import AuthenticationError, TokenVerifier
from ecoqui.adapters.inbound.http.errors import ApiError
from ecoqui.adapters.inbound.http.rate_limit import RateLimiter
from ecoqui.application.ports import PhotoStorage
from ecoqui.application.use_cases.reports import ReportService
from ecoqui.domain.reports.actor import Actor

_bearer = HTTPBearer(auto_error=False, description="JWT firmato (EdDSA o ES256)")

# Un solo IP con molti account non deve aggirare il limite per utente.
IP_LIMIT_MULTIPLIER = 5


@dataclass(frozen=True, slots=True)
class HttpDependencies:
    """Tutto ciò che l'adapter HTTP riceve già composto da `config.container`."""

    service: ReportService
    photos: PhotoStorage
    verifier: TokenVerifier
    rate_limiter: RateLimiter
    max_upload_bytes: int
    rate_limit_per_minute: int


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
        return deps.verifier.verify(credentials.credentials)
    except AuthenticationError as exc:
        raise _unauthorized("auth.invalid_token", "Token non valido o scaduto") from exc


async def current_actor(actor: Annotated[Actor | None, Depends(optional_actor)]) -> Actor:
    if actor is None:
        raise _unauthorized("auth.required", "Autenticazione richiesta")
    return actor


async def enforce_rate_limit(
    request: Request, actor: Annotated[Actor, Depends(current_actor)], deps: Deps
) -> None:
    """Limita le scritture per IP+utente (e, più largo, per solo IP).

    L'IP è quello visto da uvicorn: dietro un reverse proxy va abilitato `--proxy-headers`
    con `--forwarded-allow-ips` limitato al proxy, altrimenti X-Forwarded-For sarebbe falsificabile.
    """
    ip = request.client.host if request.client else "unknown"
    per_ip = await deps.rate_limiter.check(
        f"ip:{ip}", limit=deps.rate_limit_per_minute * IP_LIMIT_MULTIPLIER
    )
    per_user = await deps.rate_limiter.check(f"ip:{ip}|user:{actor.user_id}")
    denied = next((d for d in (per_ip, per_user) if not d.allowed), None)
    if denied is not None:
        raise ApiError(
            429,
            "rate_limit.exceeded",
            "Troppe richieste, riprova tra poco",
            headers={"Retry-After": str(denied.retry_after_s)},
        )
