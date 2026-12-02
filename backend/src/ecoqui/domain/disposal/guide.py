"""Guida allo smaltimento: regole pure, deterministiche, testate.

L'AI propone *cosa* è il rifiuto; *dove* va lo decidono queste regole, che il Comune può
leggere e verificare. Così un errore del modello non diventa mai un consiglio pericoloso.
"""

from dataclasses import dataclass
from enum import StrEnum

from ecoqui.domain.reports.waste import Packaging, Volume, WasteCategory


class DisposalDestination(StrEnum):
    DOOR_TO_DOOR = "door_to_door"  # raccolta porta a porta
    COLLECTION_CENTRE = "collection_centre"  # centro di raccolta / isola ecologica
    BOOKED_PICKUP = "booked_pickup"  # ritiro su prenotazione
    MUNICIPALITY = "municipality"  # intervento del Comune / gestore
    DO_NOT_TOUCH = "do_not_touch"  # pericoloso: non toccare, avvisare le autorità


@dataclass(frozen=True, slots=True)
class DisposalAdvice:
    destination: DisposalDestination
    citizen_can_handle: bool
    i18n_key: str
    safety_notes: tuple[str, ...] = ()


_GLOVES = "safety.gloves"
_SHARP = "safety.sharp_objects"

_BY_CATEGORY: dict[WasteCategory, DisposalDestination] = {
    WasteCategory.PLASTIC: DisposalDestination.DOOR_TO_DOOR,
    WasteCategory.PAPER: DisposalDestination.DOOR_TO_DOOR,
    WasteCategory.GLASS: DisposalDestination.DOOR_TO_DOOR,
    WasteCategory.ORGANIC: DisposalDestination.DOOR_TO_DOOR,
    WasteCategory.RESIDUAL: DisposalDestination.DOOR_TO_DOOR,
    WasteCategory.METAL: DisposalDestination.COLLECTION_CENTRE,
    WasteCategory.WEEE: DisposalDestination.COLLECTION_CENTRE,
    WasteCategory.TYRES: DisposalDestination.COLLECTION_CENTRE,
    WasteCategory.CONSTRUCTION: DisposalDestination.COLLECTION_CENTRE,
    WasteCategory.BULKY: DisposalDestination.BOOKED_PICKUP,
    WasteCategory.MIXED: DisposalDestination.COLLECTION_CENTRE,
    WasteCategory.UNKNOWN: DisposalDestination.MUNICIPALITY,
    WasteCategory.HAZARDOUS: DisposalDestination.DO_NOT_TOUCH,
}

_CITIZEN_FRIENDLY = {DisposalDestination.DOOR_TO_DOOR, DisposalDestination.COLLECTION_CENTRE}


def advise(category: WasteCategory, volume: Volume, packaging: Packaging) -> DisposalAdvice:
    if category.is_hazardous:
        return DisposalAdvice(
            destination=DisposalDestination.DO_NOT_TOUCH,
            citizen_can_handle=False,
            i18n_key="disposal.hazardous",
            safety_notes=("safety.do_not_touch", "safety.keep_distance", "safety.call_authority"),
        )

    if volume is Volume.VERY_LARGE:
        return DisposalAdvice(
            destination=DisposalDestination.MUNICIPALITY,
            citizen_can_handle=False,
            i18n_key="disposal.illegal_dump",
            safety_notes=(_GLOVES,),
        )

    destination = _BY_CATEGORY[category]

    # Quantità da furgone: anche il "porta a porta" diventa un ritiro su prenotazione.
    if volume is Volume.LARGE and destination is DisposalDestination.DOOR_TO_DOOR:
        destination = DisposalDestination.BOOKED_PICKUP

    notes: list[str] = [_GLOVES]
    if category in (WasteCategory.GLASS, WasteCategory.METAL, WasteCategory.CONSTRUCTION):
        notes.append(_SHARP)
    if packaging is Packaging.LOOSE and destination is DisposalDestination.DOOR_TO_DOOR:
        notes.append("safety.bag_it_first")

    return DisposalAdvice(
        destination=destination,
        citizen_can_handle=destination in _CITIZEN_FRIENDLY and volume is not Volume.LARGE,
        i18n_key=f"disposal.{category.value}",
        safety_notes=tuple(notes),
    )
