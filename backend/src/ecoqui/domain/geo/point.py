import math
from dataclasses import dataclass

from ecoqui.domain.shared.errors import DomainValidationError

EARTH_RADIUS_M = 6_371_008.8
# 5 decimali = ~1 m: il pin della segnalazione è preciso per tutti (decisione di prodotto).
# L'arrotondamento resta come struttura (colonna `location_public`), ma non nasconde più nulla.
PUBLIC_PRECISION_DECIMALS = 5
MAX_ACCURACY_M = 5000.0  # oltre i 5 km il GPS non dice nulla di utile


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
        """Posizione arrotondata (~1 m con 5 decimali) da mostrare pubblicamente.

        Con 5 decimali il pin pubblico coincide in pratica con quello esatto (precisione di
        2-3 m, quella del GPS): `precise` nell'API indica solo se il valore non è arrotondato.
        """
        return GeoPoint(round(self.lat, decimals), round(self.lon, decimals))


def validate_accuracy_m(accuracy_m: float | None) -> float | None:
    """Precisione del GPS in metri: maggiore di 0 e al massimo 5000, arrotondata a 0,1 m."""
    if accuracy_m is None:
        return None
    if not math.isfinite(accuracy_m) or not 0 < accuracy_m <= MAX_ACCURACY_M:
        raise DomainValidationError("Precisione del GPS non valida", code="geo.accuracy")
    rounded = round(accuracy_m, 1)
    if rounded <= 0:  # 0,04 m arrotondato darebbe 0: la precisione non può essere nulla
        raise DomainValidationError("Precisione del GPS non valida", code="geo.accuracy")
    return rounded
