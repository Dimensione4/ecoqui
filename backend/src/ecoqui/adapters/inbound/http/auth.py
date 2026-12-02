"""Autenticazione Bearer JWT. L'API verifica i token, non li emette."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Final, Protocol

import jwt

from ecoqui.domain.reports.actor import Actor, Role
from ecoqui.domain.shared.errors import DomainValidationError

# Elenco esplicito: niente "none", niente HS* (evita l'attacco di confusione degli algoritmi,
# in cui una chiave pubblica verrebbe usata come segreto HMAC).
ALLOWED_ALGORITHMS: Final = ["EdDSA", "ES256"]
REQUIRED_CLAIMS: Final = ["exp", "iss", "aud", "sub"]
MAX_SUBJECT_LEN = 128


class AuthenticationError(Exception):
    """Token assente, scaduto, firmato male o con claim non accettabili.

    `public_message` (se presente) è un testo sicuro da mostrare al client; altrimenti
    l'API risponde con un messaggio generico, senza rivelare perché il token è stato rifiutato.
    """

    def __init__(
        self,
        message: str,
        *,
        code: str = "auth.invalid_token",
        public_message: str | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.public_message = public_message


class AuthServiceUnavailable(Exception):
    """Non si riesce a ottenere le chiavi dall'identity provider (rete, provider spento)."""


class TokenVerifier(Protocol):
    async def verify(self, token: str) -> Actor: ...


@dataclass(frozen=True, slots=True)
class JwtVerifier:
    """Verifica con una chiave pubblica statica (sviluppo e test; in produzione si usa OIDC).

    Controlla firma, scadenza (`exp`), emittente (`iss`) e destinatario (`aud`).

    Claim usati: `sub` (id utente), `role` (citizen | municipality | admin, default citizen),
    `municipality_code` (ISTAT, 6 cifre: obbligatorio per `municipality`).
    """

    public_key: str
    issuer: str
    audience: str
    leeway_s: int = 30

    async def verify(self, token: str) -> Actor:
        try:
            claims = jwt.decode(
                token,
                self.public_key,
                algorithms=ALLOWED_ALGORITHMS,
                issuer=self.issuer,
                audience=self.audience,
                leeway=self.leeway_s,
                options={"require": REQUIRED_CLAIMS},
            )
        except (jwt.PyJWTError, ValueError, TypeError) as exc:
            raise AuthenticationError("Token non valido") from exc

        subject = claims.get("sub")
        if not isinstance(subject, str) or not subject or len(subject) > MAX_SUBJECT_LEN:
            raise AuthenticationError("Soggetto del token non valido")
        try:
            role = Role(claims.get("role", Role.CITIZEN.value))
        except ValueError as exc:
            raise AuthenticationError("Ruolo del token non valido") from exc
        municipality = claims.get("municipality_code")
        if municipality is not None and not isinstance(municipality, str):
            raise AuthenticationError("Codice Comune non valido")
        if role is Role.MUNICIPALITY and municipality is None:
            # Un operatore senza Comune non potrebbe governare nulla: token malformato.
            raise AuthenticationError("Codice Comune mancante")
        try:
            return Actor(user_id=subject, role=role, municipality_code=municipality)
        except DomainValidationError as exc:  # codice ISTAT non di 6 cifre
            raise AuthenticationError("Codice Comune non valido") from exc
