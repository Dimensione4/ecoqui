"""Centri di raccolta vicini: unione delle fonti, distanze, ordine e "aperto adesso"."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Sequence
from dataclasses import dataclass

from ecoqui.application.ports import Clock, CollectionCentreSource, MunicipalityLocator
from ecoqui.domain.disposal.centres import CollectionCentre, Municipality, is_open
from ecoqui.domain.geo.point import GeoPoint

logger = logging.getLogger(__name__)

DEFAULT_RADIUS_M = 15_000
MIN_RADIUS_M = 1_000
MAX_RADIUS_M = 50_000
MAX_CENTRES = 10
DUPLICATE_DISTANCE_M = 150  # due centri più vicini di così sono lo stesso posto


def clamp_radius_m(radius_m: float) -> float:
    return max(float(MIN_RADIUS_M), min(float(MAX_RADIUS_M), radius_m))


def merge_centres(
    groups: Sequence[Sequence[CollectionCentre]], *, within_m: float = DUPLICATE_DISTANCE_M
) -> list[CollectionCentre]:
    """Unisce i gruppi in ordine di priorità, scartando i doppioni.

    Un centro a meno di `within_m` metri da uno già tenuto è lo stesso posto: vince il primo,
    cioè quello del gruppo più affidabile (il registro curato prima di OpenStreetMap).
    """
    kept: list[CollectionCentre] = []
    for group in groups:
        for centre in group:
            if all(centre.location.distance_m(k.location) > within_m for k in kept):
                kept.append(centre)
    return kept


@dataclass(slots=True)
class CompositeCentreSource:
    """Interroga più fonti insieme; una che fallisce non toglie i risultati delle altre.

    L'ordine delle fonti è la priorità in caso di doppioni.
    """

    sources: Sequence[CollectionCentreSource]

    async def near(self, point: GeoPoint, radius_m: float) -> list[CollectionCentre]:
        results = await asyncio.gather(*(self._safe(s, point, radius_m) for s in self.sources))
        return merge_centres(results)

    @staticmethod
    async def _safe(
        source: CollectionCentreSource, point: GeoPoint, radius_m: float
    ) -> list[CollectionCentre]:
        try:
            return await source.near(point, radius_m)
        except Exception:  # una fonte esterna non deve rompere la risposta
            logger.warning("fonte di centri di raccolta non disponibile", exc_info=True)
            return []


@dataclass(frozen=True, slots=True)
class CentreView:
    centre: CollectionCentre
    distance_m: int
    open_now: bool


@dataclass(frozen=True, slots=True)
class NearbyCentres:
    municipality: Municipality | None
    centres: tuple[CentreView, ...]


@dataclass(slots=True)
class CollectionCentreService:
    source: CollectionCentreSource
    locator: MunicipalityLocator
    clock: Clock

    async def nearby(self, point: GeoPoint, radius_m: float = DEFAULT_RADIUS_M) -> NearbyCentres:
        radius = clamp_radius_m(radius_m)
        found, municipality = await asyncio.gather(
            self.source.near(point, radius), self.locator.locate(point)
        )
        now = self.clock.now()
        views: list[CentreView] = []
        for centre in found:
            distance = centre.location.distance_m(point)
            if distance <= radius:
                views.append(
                    CentreView(
                        centre=centre, distance_m=round(distance), open_now=is_open(centre, now)
                    )
                )
        views.sort(key=lambda v: (v.distance_m, v.centre.id))
        return NearbyCentres(municipality=municipality, centres=tuple(views[:MAX_CENTRES]))
