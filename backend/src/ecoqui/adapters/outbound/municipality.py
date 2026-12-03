"""Risoluzione del Comune (codice ISTAT) a partire da un punto."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Protocol

from ecoqui.domain.disposal.centres import Municipality
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.reports.actor import validate_municipality_code
from ecoqui.domain.shared.errors import DomainValidationError


@dataclass(frozen=True, slots=True)
class MunicipalityArea:
    """Un Comune approssimato con un rettangolo (bounding box) in gradi WGS84."""

    code: str
    name: str
    min_lat: float
    min_lon: float
    max_lat: float
    max_lon: float

    def __post_init__(self) -> None:
        validate_municipality_code(self.code)
        if not (-90 <= self.min_lat < self.max_lat <= 90):
            raise DomainValidationError(
                "Latitudini della bbox non valide", code="municipality.bbox"
            )
        if not (-180 <= self.min_lon < self.max_lon <= 180):
            raise DomainValidationError(
                "Longitudini della bbox non valide", code="municipality.bbox"
            )

    @property
    def span(self) -> float:
        return (self.max_lat - self.min_lat) * (self.max_lon - self.min_lon)

    def contains(self, point: GeoPoint) -> bool:
        return (
            self.min_lat <= point.lat <= self.max_lat and self.min_lon <= point.lon <= self.max_lon
        )


class MunicipalityLocatorLike(Protocol):
    async def locate(self, point: GeoPoint) -> Municipality | None: ...


# Bariano (BG), ISTAT 016018: rettangolo un po' più largo del territorio comunale.
BARIANO = MunicipalityArea(
    code="016018", name="Bariano", min_lat=45.495, min_lon=9.670, max_lat=45.535, max_lon=9.730
)


class BoundingBoxMunicipalityResolver:
    """Assegna il Comune con un rettangolo per Comune. Fuori da tutti i rettangoli: `None`.

    Approssimazione: vicino ai confini un punto può finire nel Comune sbagliato, e un
    rettangolo contiene anche pezzi dei Comuni confinanti. Se due rettangoli si sovrappongono
    vince il più piccolo.

    TODO(confini-istat): sostituire con i confini amministrativi ISTAT caricati in PostGIS
    (tabella `municipalities` con geometria MultiPolygon) e interrogarli con
    `ST_Contains(boundary, ST_SetSRID(ST_MakePoint(lon, lat), 4326))`, con indice GIST.
    """

    def __init__(self, areas: Sequence[MunicipalityArea] = (BARIANO,)) -> None:
        self._areas = tuple(sorted(areas, key=lambda area: area.span))

    async def resolve(self, point: GeoPoint) -> str | None:
        for area in self._areas:
            if area.contains(point):
                return area.code
        return None


class AreaMunicipalityLocator:
    """`MunicipalityLocator` con i rettangoli locali: ripiego quando OpenStreetMap non risponde."""

    def __init__(self, areas: Sequence[MunicipalityArea] = (BARIANO,)) -> None:
        self._areas = tuple(sorted(areas, key=lambda area: area.span))

    async def locate(self, point: GeoPoint) -> Municipality | None:
        for area in self._areas:
            if area.contains(point):
                return Municipality(code=area.code, name=area.name)
        return None


class ChainedMunicipalityLocator:
    """Chiede ai locator in ordine e restituisce la prima risposta (mai eccezioni)."""

    def __init__(self, locators: Sequence[MunicipalityLocatorLike]) -> None:
        self._locators = tuple(locators)

    async def locate(self, point: GeoPoint) -> Municipality | None:
        for locator in self._locators:
            found = await locator.locate(point)
            if found is not None:
                return found
        return None
