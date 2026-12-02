import re
from dataclasses import dataclass
from enum import StrEnum

from ecoqui.domain.shared.errors import DomainValidationError

ISTAT_CODE = re.compile(r"^\d{6}$")


def validate_municipality_code(code: str | None) -> str | None:
    """Codice ISTAT del Comune (6 cifre, es. Bariano = 016018)."""
    if code is not None and not ISTAT_CODE.fullmatch(code):
        raise DomainValidationError("Codice ISTAT non valido", code="municipality.code")
    return code


class Role(StrEnum):
    CITIZEN = "citizen"
    MUNICIPALITY = "municipality"  # operatore del Comune / ufficio ecologia
    ADMIN = "admin"


@dataclass(frozen=True, slots=True)
class Actor:
    """Chi compie un'azione. Arriva già autenticato dall'adapter di ingresso."""

    user_id: str
    role: Role
    municipality_code: str | None = None  # codice ISTAT del Comune, per gli operatori

    def __post_init__(self) -> None:
        validate_municipality_code(self.municipality_code)

    @property
    def is_authority(self) -> bool:
        return self.role in (Role.MUNICIPALITY, Role.ADMIN)

    def governs(self, municipality_code: str | None) -> bool:
        """Può agire come autorità su una segnalazione di quel Comune?

        L'amministratore governa ovunque; un operatore solo il proprio Comune.
        """
        if self.role is Role.ADMIN:
            return True
        return (
            self.role is Role.MUNICIPALITY
            and self.municipality_code is not None
            and self.municipality_code == municipality_code
        )
