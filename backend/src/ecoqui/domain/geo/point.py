import math
from dataclasses import dataclass

from ecoqui.domain.shared.errors import DomainValidationError

EARTH_RADIUS_M = 6_371_008.8
PUBLIC_PRECISION_DECIMALS = 3  # ~100 m: precisione mostrata a chi non governa la segnalazione


@dataclass(frozen=True, slots=True)
class GeoPoint:
    """Punto WGS84 (EPSG:4326)."""

    lat: float
    lon: float

    def __post_init__(self) -> None:
        if not (math.isfinite(self.lat) and math.isfinite(self.lon)):
            raise DomainValidationError("Coordinate non numeriche", code="geo.not_finite")
        if not -90 <= self.lat <= 90:
            raise DomainValidationError("Latitudine fuori intervallo", code="geo.lat_range")
        if not -180 <= self.lon <= 180:
            raise DomainValidationError("Longitudine fuori intervallo", code="geo.lon_range")

    def distance_m(self, other: "GeoPoint") -> float:
        """Distanza ortodromica (formula di Haversine), in metri."""
        phi1, phi2 = math.radians(self.lat), math.radians(other.lat)
        dphi = phi2 - phi1
        dlmb = math.radians(other.lon - self.lon)
        a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlmb / 2) ** 2
        return 2 * EARTH_RADIUS_M * math.asin(math.sqrt(a))

    def coarsened(self, decimals: int = PUBLIC_PRECISION_DECIMALS) -> "GeoPoint":
        """Posizione arrotondata (~100 m con 3 decimali) da mostrare pubblicamente.

        La posizione esatta resta visibile solo a Comune e a chi prende in carico la pulizia:
        evita di esporre la casa o le abitudini di chi segnala.
        """
        return GeoPoint(round(self.lat, decimals), round(self.lon, decimals))
