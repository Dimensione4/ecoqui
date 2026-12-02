"""Contesto territoriale della segnalazione (vicinanza a corsi d'acqua e scuole)."""

from __future__ import annotations

from ecoqui.domain.geo.point import GeoPoint


class NullEnvironment:
    """Non conosce il territorio: la priorità si calcola senza questi fattori.

    TODO(overpass): implementare `OverpassEnvironment` con la Overpass API di OpenStreetMap:
      - acqua: `nwr(around:R,lat,lon)[waterway~"river|stream|canal"|natural=water]`
      - scuole: `nwr(around:R,lat,lon)[amenity~"school|kindergarten"]`
    Servono: client httpx con timeout breve, cache per cella (~250 m) con TTL lungo (i dati
    OSM cambiano di rado), rispetto della usage policy (User-Agent, niente raffiche) e
    degrado a `None` se il servizio non risponde. Alla Overpass va inviata la posizione
    arrotondata, non quella esatta.
    """

    async def distance_to_water_m(self, point: GeoPoint) -> float | None:
        return None

    async def distance_to_school_m(self, point: GeoPoint) -> float | None:
        return None
