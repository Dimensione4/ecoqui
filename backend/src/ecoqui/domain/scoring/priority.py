"""Priorità d'intervento (0–100): aiuta il Comune a decidere da dove partire.

Pesi espliciti e documentati: la formula è trasparente e discutibile in Consiglio comunale,
non una scatola nera.
"""

from dataclasses import dataclass
from datetime import datetime

from ecoqui.domain.reports.waste import Volume, WasteCategory

_CATEGORY_WEIGHT: dict[WasteCategory, int] = {
    WasteCategory.HAZARDOUS: 45,
    WasteCategory.TYRES: 22,
    WasteCategory.WEEE: 22,
    WasteCategory.CONSTRUCTION: 20,
    WasteCategory.BULKY: 16,
    WasteCategory.MIXED: 15,
    WasteCategory.UNKNOWN: 15,
    WasteCategory.GLASS: 12,
    WasteCategory.METAL: 12,
    WasteCategory.RESIDUAL: 10,
    WasteCategory.PLASTIC: 10,
    WasteCategory.ORGANIC: 6,
    WasteCategory.PAPER: 6,
}
_VOLUME_WEIGHT: dict[Volume, int] = {
    Volume.SMALL: 0,
    Volume.MEDIUM: 8,
    Volume.LARGE: 16,
    Volume.VERY_LARGE: 25,
}
_MAX_CONFIRMATION_BONUS = 10
_MAX_AGE_BONUS = 10
_WATER_RADIUS_M = 50
_SCHOOL_RADIUS_M = 200


@dataclass(frozen=True, slots=True, kw_only=True)
class PriorityInput:
    category: WasteCategory
    volume: Volume
    confirmations: int
    near_water_m: float | None  # distanza dal corso d'acqua più vicino, se nota
    near_school_m: float | None  # distanza dalla scuola/parco giochi più vicini, se nota
    submitted_at: datetime


def priority_score(data: PriorityInput, *, now: datetime) -> int:
    score = _CATEGORY_WEIGHT[data.category] + _VOLUME_WEIGHT[data.volume]

    if data.near_water_m is not None and data.near_water_m <= _WATER_RADIUS_M:
        score += 15  # rischio di inquinamento di rogge e falda
    if data.near_school_m is not None and data.near_school_m <= _SCHOOL_RADIUS_M:
        score += 10

    score += min(max(data.confirmations, 0) * 2, _MAX_CONFIRMATION_BONUS)

    age_days = max((now - data.submitted_at).days, 0)
    score += min(age_days // 3, _MAX_AGE_BONUS)

    return max(0, min(100, score))
