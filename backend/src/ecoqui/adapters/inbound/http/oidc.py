"""Verifica dei token di un identity provider OIDC (es. Zitadel) tramite JWKS.

- Le chiavi pubbliche si scaricano dal JWKS (URL configurato o ricavato dalla discovery
  `{issuer}/.well-known/openid-configuration`), si tengono in cache e si ricaricano quando
  scade la cache o arriva un `kid` sconosciuto (rotazione), con un intervallo minimo tra due
  ricariche così che `kid` inventati non facciano partire una raffica di richieste al provider.
- Le richieste di rete sono asincrone e con timeout breve: l'event loop non si blocca mai.
- Algoritmi ammessi: RS256, ES256, EdDSA, ciascuno solo con il tipo di chiave che gli compete.
  Mai HS* (confusione di algoritmi) e mai `none`.
"""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable
from typing import Any, Final

import jwt
from jwt import PyJWK, PyJWKSet

from ecoqui.adapters.inbound.http.auth import (
    MAX_SUBJECT_LEN,
    REQUIRED_CLAIMS,
    AuthenticationError,
    AuthServiceUnavailable,
)
from ecoqui.adapters.inbound.http.zitadel_roles import RoleMappingError, actor_from_zitadel_claims
from ecoqui.domain.reports.actor import Actor
from ecoqui.domain.shared.errors import DomainValidationError

logger = logging.getLogger(__name__)

OIDC_ALGORITHMS: Final = ["RS256", "ES256", "EdDSA"]
# Un tipo di chiave per algoritmo: una chiave RSA non può "firmare" ES256, e viceversa.
_ALGORITHM_BY_KEY_TYPE: Final = {"RSA": "RS256", "EC": "ES256", "OKP": "EdDSA"}
DISCOVERY_PATH: Final = "/.well-known/openid-configuration"
HTTP_TIMEOUT_S = 5.0
MAX_RESPONSE_BYTES = 1024 * 1024

JsonFetcher = Callable[[str], Awaitable[dict[str, Any]]]


async def fetch_json_http(url: str) -> dict[str, Any]:
    """Scarica un documento JSON: timeout breve, niente redirect, dimensione massima."""
    import httpx  # noqa: PLC0415 - import pigro, serve solo con un provider OIDC

    timeout = httpx.Timeout(HTTP_TIMEOUT_S)
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
        response = await client.get(url, headers={"Accept": "application/json"})
        response.raise_for_status()
        if len(response.content) > MAX_RESPONSE_BYTES:
            raise ValueError("Risposta troppo grande")
        data = response.json()
    if not isinstance(data, dict):
        raise TypeError("Il documento non è un oggetto JSON")
    return data


class JwksKeyProvider:
    """Chiavi di firma dell'identity provider, con cache e ricarica su `kid` sconosciuto."""

    def __init__(
        self,
        *,
        issuer: str,
        jwks_url: str | None = None,
        fetch: JsonFetcher = fetch_json_http,
        ttl_s: float = 3600.0,
        min_refresh_interval_s: float = 30.0,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._issuer = issuer
        self._jwks_url = jwks_url
        self._fetch = fetch
        self._ttl_s = ttl_s
        self._min_refresh_interval_s = min_refresh_interval_s
        self._clock = clock
        self._keys: dict[str, PyJWK] | None = None
        self._loaded_at = 0.0
        self._last_attempt: float | None = None
        self._lock = asyncio.Lock()

    async def get_key(self, kid: str) -> PyJWK:
        """La chiave con quel `kid`; `AuthenticationError` se non esiste anche dopo la ricarica."""
        keys = self._keys
        if keys is None or self._clock() - self._loaded_at >= self._ttl_s:
            keys = await self._reload(wanted_kid=None)
        key = keys.get(kid)
        if key is None:
            keys = await self._reload(wanted_kid=kid)  # rotazione: forse è una chiave nuova
            key = keys.get(kid)
        if key is None:
            raise AuthenticationError("kid sconosciuto")
        return key

    async def _reload(self, *, wanted_kid: str | None) -> dict[str, PyJWK]:
        async with self._lock:
            now = self._clock()
            too_soon = (
                self._last_attempt is not None
                and now - self._last_attempt < self._min_refresh_interval_s
            )
            if self._keys is not None:
                if wanted_kid is not None and wanted_kid in self._keys:
                    return self._keys  # nel frattempo l'ha già ricaricato un'altra richiesta
                if too_soon:
                    return self._keys  # troppo presto per riprovare
            elif too_soon:
                # Primo caricamento appena fallito: non martellare un provider che non risponde.
                raise AuthServiceUnavailable("JWKS non disponibile (ultimo tentativo fallito)")
            self._last_attempt = now
            try:
                keys = await self._download()
            except Exception as exc:
                if self._keys is not None:
                    logger.warning("JWKS non aggiornato (%s): uso le chiavi in cache", exc)
                    return self._keys
                raise AuthServiceUnavailable("Impossibile ottenere il JWKS") from exc
            self._keys = keys
            self._loaded_at = now
            return keys

    async def _download(self) -> dict[str, PyJWK]:
        url = await self._resolve_jwks_url()
        document = await self._fetch(url)
        raw_keys = document.get("keys")
        if not isinstance(raw_keys, list):
            raise ValueError("JWKS senza elenco `keys`")
        key_set = PyJWKSet.from_dict({"keys": raw_keys})
        keys = {
            key.key_id: key
            for key in key_set.keys
            if key.key_id and key.public_key_use in (None, "sig")
        }
        if not keys:
            raise ValueError("Il JWKS non contiene chiavi di firma con `kid`")
        logger.info("JWKS caricato: %d chiavi", len(keys))
        return keys

    async def _resolve_jwks_url(self) -> str:
        if self._jwks_url is not None:
            return self._jwks_url
        discovery_url = self._issuer.rstrip("/") + DISCOVERY_PATH
        document = await self._fetch(discovery_url)
        if document.get("issuer") != self._issuer:
            raise ValueError("La discovery dichiara un issuer diverso da quello configurato")
        jwks_uri = document.get("jwks_uri")
        if not isinstance(jwks_uri, str) or not jwks_uri:
            raise ValueError("La discovery non contiene `jwks_uri`")
        if not jwks_uri.startswith(("https://", "http://localhost", "http://127.0.0.1")):
            raise ValueError("`jwks_uri` deve essere https")
        self._jwks_url = jwks_uri
        return jwks_uri


class OidcTokenVerifier:
    """Verifica firma (via JWKS), `exp`, `iss`, `aud`, `sub` e traduce i ruoli Zitadel."""

    def __init__(
        self,
        *,
        issuer: str,
        audience: str,
        keys: JwksKeyProvider,
        leeway_s: int = 30,
    ) -> None:
        self._issuer = issuer
        self._audience = audience
        self._keys = keys
        self._leeway_s = leeway_s

    async def verify(self, token: str) -> Actor:
        try:
            header = jwt.get_unverified_header(token)
        except (jwt.PyJWTError, ValueError, TypeError) as exc:
            raise AuthenticationError("Intestazione del token non valida") from exc

        algorithm = header.get("alg")
        if not isinstance(algorithm, str) or algorithm not in OIDC_ALGORITHMS:
            raise AuthenticationError(f"Algoritmo non consentito: {algorithm!r}")
        kid = header.get("kid")
        if not isinstance(kid, str) or not kid:
            raise AuthenticationError("Token senza kid")

        key = await self._keys.get_key(kid)
        if _ALGORITHM_BY_KEY_TYPE.get(key.key_type or "") != algorithm:
            raise AuthenticationError("Algoritmo incompatibile con il tipo di chiave")

        try:
            claims = jwt.decode(
                token,
                key.key,
                algorithms=[algorithm],
                issuer=self._issuer,
                audience=self._audience,
                leeway=self._leeway_s,
                options={"require": REQUIRED_CLAIMS},
            )
        except (jwt.PyJWTError, ValueError, TypeError) as exc:
            raise AuthenticationError("Token non valido") from exc

        subject = claims.get("sub")
        if not isinstance(subject, str) or not subject or len(subject) > MAX_SUBJECT_LEN:
            raise AuthenticationError("Soggetto del token non valido")
        try:
            return actor_from_zitadel_claims(claims, subject=subject, project_id=self._audience)
        except RoleMappingError as exc:
            raise AuthenticationError(
                str(exc), code=exc.code, public_message=exc.public_message
            ) from exc
        except DomainValidationError as exc:
            raise AuthenticationError("Dati dell'utente non validi") from exc
