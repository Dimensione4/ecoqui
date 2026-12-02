from dataclasses import dataclass
from enum import StrEnum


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

    @property
    def is_authority(self) -> bool:
        return self.role in (Role.MUNICIPALITY, Role.ADMIN)
