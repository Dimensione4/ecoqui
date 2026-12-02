import math
from dataclasses import dataclass
from enum import StrEnum

from ecoqui.domain.shared.errors import DomainValidationError

HUMAN_REVIEW_THRESHOLD = 0.6


class WasteCategory(StrEnum):
    """Categorie allineate alla raccolta differenziata dei Comuni italiani."""

    PLASTIC = "plastic"  # plastica e lattine
    PAPER = "paper"  # carta e cartone
    GLASS = "glass"  # vetro
    METAL = "metal"  # metalli/ferro
    ORGANIC = "organic"  # umido, sfalci e potature
    RESIDUAL = "residual"  # secco indifferenziato
    BULKY = "bulky"  # ingombranti (mobili, materassi)
    WEEE = "weee"  # RAEE: elettrici ed elettronici
    TYRES = "tyres"  # pneumatici
    CONSTRUCTION = "construction"  # inerti da demolizione
    HAZARDOUS = "hazardous"  # amianto/eternit, vernici, oli, batterie, chimici
    MIXED = "mixed"  # mix di più categorie
    UNKNOWN = "unknown"

    @property
    def is_hazardous(self) -> bool:
        return self is WasteCategory.HAZARDOUS


class Volume(StrEnum):
    SMALL = "small"  # un sacchetto, pochi oggetti
    MEDIUM = "medium"  # più sacchi, sta in un'auto
    LARGE = "large"  # serve un furgone
    VERY_LARGE = "very_large"  # discarica abusiva, mezzi del Comune


class Packaging(StrEnum):
    LOOSE = "loose"  # sparsi
    BAGGED = "bagged"  # in sacchi
    CONTAINER = "container"  # in secchi/bidoni/scatole


@dataclass(frozen=True, slots=True, kw_only=True)
class Classification:
    """Esito di una classificazione (AI o umana) di quanto fotografato."""

    category: WasteCategory
    confidence: float
    volume: Volume
    packaging: Packaging
    model_version: str
    labels: tuple[str, ...] = ()
    by_human: bool = False

    def __post_init__(self) -> None:
        if not math.isfinite(self.confidence) or not 0.0 <= self.confidence <= 1.0:
            raise DomainValidationError(
                "La confidenza deve essere tra 0 e 1", code="classification.confidence"
            )
        if not self.model_version.strip():
            raise DomainValidationError("Versione modello mancante", code="classification.model")
        if len(self.labels) > 20:
            raise DomainValidationError("Troppe etichette", code="classification.labels")

    @property
    def needs_human_review(self) -> bool:
        if self.by_human:
            return False
        return self.confidence < HUMAN_REVIEW_THRESHOLD or self.category is WasteCategory.UNKNOWN
