"""Profilo pubblico di chi segnala: la "firma" mostrata sulle segnalazioni.

Contiene solo ciò che la persona sceglie di mostrare: un nome (facoltativo) e un avatar.
Mai identificativi dell'account, né email.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from ecoqui.domain.shared.errors import DomainValidationError

MIN_DISPLAY_NAME = 2
MAX_DISPLAY_NAME = 30
ANONYMOUS_NAME = "Un cittadino"  # come si presenta chi non ha scelto un nome
_ALLOWED_PUNCTUATION = " ._-'’"
_FORBIDDEN_FRAGMENTS = ("http", "www", "@")  # niente link né email


class Avatar(StrEnum):
    SEEDLING = "seedling"  # germoglio
    DECIDUOUS_TREE = "deciduous_tree"
    RECYCLING = "recycling"
    BROOM = "broom"
    LEAF = "leaf"
    SUNFLOWER = "sunflower"
    HEDGEHOG = "hedgehog"
    FOX = "fox"
    OWL = "owl"
    HONEYBEE = "honeybee"
    TURTLE = "turtle"
    GLOBE = "globe"


DEFAULT_AVATAR = Avatar.SEEDLING


def validate_display_name(name: str | None) -> str | None:
    """Nome pubblico: tolti gli spazi ai bordi, da 2 a 30 caratteri, niente link né email.

    Ammessi lettere (anche accentate), cifre, spazi e `. _ - '`. Un nome vuoto equivale a
    nessun nome (`None`): chi segnala compare come "Un cittadino".
    """
    if name is None:
        return None
    text = name.strip()
    if not text:
        return None
    if not MIN_DISPLAY_NAME <= len(text) <= MAX_DISPLAY_NAME:
        raise DomainValidationError(
            f"Il nome deve avere da {MIN_DISPLAY_NAME} a {MAX_DISPLAY_NAME} caratteri",
            code="profile.display_name",
        )
    if any(not (c.isalpha() or c.isdigit() or c in _ALLOWED_PUNCTUATION) for c in text):
        raise DomainValidationError(
            "Il nome può contenere lettere, numeri, spazi e . _ - '", code="profile.display_name"
        )
    lowered = text.lower()
    if any(fragment in lowered for fragment in _FORBIDDEN_FRAGMENTS):
        raise DomainValidationError(
            "Il nome non può contenere link o indirizzi email", code="profile.display_name"
        )
    return text


@dataclass(frozen=True, slots=True)
class PublicProfile:
    user_id: str
    display_name: str | None = None
    avatar: Avatar = DEFAULT_AVATAR

    def __post_init__(self) -> None:
        if not self.user_id.strip():
            raise DomainValidationError("Utente mancante", code="profile.user")
        object.__setattr__(self, "display_name", validate_display_name(self.display_name))
        object.__setattr__(self, "avatar", Avatar(self.avatar))

    @property
    def shown_name(self) -> str:
        """Il nome da mostrare: quello scelto oppure "Un cittadino"."""
        return self.display_name or ANONYMOUS_NAME
