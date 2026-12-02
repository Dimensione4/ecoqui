"""Dai ruoli di progetto di Zitadel all'`Actor` di Ecoqui.

Zitadel inserisce i ruoli nel token come oggetto `{ "<ruolo>": { "<orgId>": "<dominio>" } }`,
nel claim `urn:zitadel:iam:org:project:roles` (tutti i progetti richiesti) e/o in
`urn:zitadel:iam:org:project:<projectId>:roles` (un progetto).

Convenzione dei nomi dei ruoli in Ecoqui:
  - `admin`                      -> Role.ADMIN
  - `municipality.<ISTAT 6 cifre>` -> Role.MUNICIPALITY per quel Comune (es. `municipality.016018`)
  - nessun ruolo riconosciuto    -> Role.CITIZEN
Con più ruoli prevale `admin`. Due Comuni diversi sono ambigui e il token è rifiutato.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any, Final

from ecoqui.domain.reports.actor import Actor, Role

ROLES_CLAIM: Final = "urn:zitadel:iam:org:project:roles"
ADMIN_ROLE: Final = "admin"
MUNICIPALITY_PREFIX: Final = "municipality."
_MUNICIPALITY_ROLE = re.compile(r"^municipality\.(\d{6})$")


class RoleMappingError(Exception):
    """I ruoli del token non si possono tradurre in un `Actor` univoco."""

    def __init__(self, message: str, *, code: str, public_message: str) -> None:
        super().__init__(message)
        self.code = code
        self.public_message = public_message


def project_roles_claim(project_id: str) -> str:
    return f"urn:zitadel:iam:org:project:{project_id}:roles"


def role_names(claims: Mapping[str, Any], *, project_id: str | None) -> set[str]:
    """Nomi dei ruoli dal claim generale e, se noto, da quello del progetto `project_id`."""
    claim_names = [ROLES_CLAIM]
    if project_id:
        claim_names.append(project_roles_claim(project_id))
    names: set[str] = set()
    for claim in claim_names:
        value = claims.get(claim)
        if value is None:
            continue
        if not isinstance(value, dict):
            raise RoleMappingError(
                f"Claim dei ruoli non è un oggetto: {claim}",
                code="auth.invalid_roles",
                public_message="Ruoli del token non validi",
            )
        names.update(str(name) for name in value)
    return names


def actor_from_zitadel_claims(
    claims: Mapping[str, Any], *, subject: str, project_id: str | None = None
) -> Actor:
    names = role_names(claims, project_id=project_id)
    if ADMIN_ROLE in names:
        return Actor(user_id=subject, role=Role.ADMIN)

    codes: set[str] = set()
    for name in names:
        if not name.startswith(MUNICIPALITY_PREFIX):
            continue  # ruoli di altre applicazioni dello stesso progetto: ignorati
        match = _MUNICIPALITY_ROLE.fullmatch(name)
        if match is None:
            raise RoleMappingError(
                f"Ruolo municipality con codice non valido: {name!r}",
                code="auth.invalid_roles",
                public_message=(
                    "Ruolo di Comune non valido: il formato è municipality.<codice ISTAT a 6 cifre>"
                ),
            )
        codes.add(match.group(1))

    if len(codes) > 1:
        raise RoleMappingError(
            f"Più ruoli municipality: {sorted(codes)}",
            code="auth.ambiguous_roles",
            public_message=(
                "L'account ha ruoli per più Comuni: ne serve uno solo. Contatta l'amministratore"
            ),
        )
    if codes:
        return Actor(user_id=subject, role=Role.MUNICIPALITY, municipality_code=codes.pop())
    return Actor(user_id=subject, role=Role.CITIZEN)
