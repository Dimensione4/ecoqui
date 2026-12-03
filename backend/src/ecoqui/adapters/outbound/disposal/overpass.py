"""OpenStreetMap via Overpass API: centri di raccolta e Comune di un punto.

Si rispetta la usage policy di Overpass: User-Agent identificabile, timeout breve, cache
lunga (i dati cambiano di rado) e nessuna ripetizione sugli errori. All'esterno va solo la
posizione arrotondata (3 decimali, ~100 m per i centri; 4 per il Comune), mai quella precisa.
Qualsiasi guasto di rete o di formato si traduce in un risultato vuoto: mai un 500.
"""

from __future__ import annotations

import logging
import re
from collections.abc import Sequence
from typing import Any

import httpx

from ecoqui.adapters.outbound.disposal.cache import TtlCache
from ecoqui.domain.disposal.centres import (
    CollectionCentre,
    Municipality,
    parse_opening_hours,
)
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.shared.errors import DomainValidationError

logger = logging.getLogger(__name__)

DEFAULT_OVERPASS_URL = "https://overpass-api.de/api/interpreter"
# Istanze pubbliche alternative: il server principale è spesso sovraccarico (502/504/429).
DEFAULT_OVERPASS_MIRRORS = (
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)
USER_AGENT = "Ecoqui/1.0 (+https://ecoqui.dimensione4.it)"
DEFAULT_TIMEOUT_S = 10.0
CACHE_TTL_S = 12 * 60 * 60
CENTRE_KEY_DECIMALS = 3  # ~100 m
LOCALITY_KEY_DECIMALS = 4  # ~10 m
SEARCH_MARGIN_M = 150  # copre lo scarto dovuto all'arrotondamento del centro di ricerca
DEFAULT_CENTRE_NAME = "Centro di raccolta"
_OSM_KINDS = ("node", "way", "relation")
_MAX_TEXT = 200
_MAX_RAW_HOURS = 300
_ISTAT = re.compile(r"^\d{5,6}$")

# Errori attesi da rete e formato della risposta: tutti degradano a "nessun risultato".
_FAILURES = (httpx.HTTPError, ValueError, KeyError, TypeError, DomainValidationError)


def build_http_client(timeout_s: float = DEFAULT_TIMEOUT_S) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        timeout=timeout_s, headers={"User-Agent": USER_AGENT}, follow_redirects=False
    )


def _worth_another_server(error: httpx.HTTPError) -> bool:
    """Server occupato o irraggiungibile: un'altra istanza può rispondere.

    Una query errata (4xx diverso da 429) fallirebbe ovunque: niente altri tentativi.
    """
    if isinstance(error, httpx.HTTPStatusError):
        status = error.response.status_code
        return status == 429 or status >= 500
    return True  # timeout, connessione rifiutata, DNS...


class OverpassClient:
    """Esegue una query Overpass QL e restituisce gli `elements` della risposta JSON.

    Con più URL prova le istanze in ordine e passa alla successiva solo se il server è
    occupato o non risponde; se falliscono tutte rilancia l'ultimo errore.
    """

    def __init__(
        self, http: httpx.AsyncClient, url: str | Sequence[str] = DEFAULT_OVERPASS_URL
    ) -> None:
        urls = (url,) if isinstance(url, str) else tuple(url)
        if not urls:
            raise ValueError("Serve almeno un URL Overpass")
        self._http = http
        self._urls = urls

    async def query(self, ql: str) -> list[dict[str, Any]]:
        last: httpx.HTTPError | None = None
        for url in self._urls:
            try:
                response = await self._http.post(url, data={"data": ql})
                response.raise_for_status()
            except httpx.HTTPError as error:
                if not _worth_another_server(error):
                    raise
                logger.info("Overpass: %s non disponibile, provo il successivo", url)
                last = error
                continue
            return self._elements(response)
        if last is None:  # impossibile: c'è sempre almeno un URL, quindi almeno un tentativo
            raise RuntimeError("Overpass: nessun tentativo eseguito")
        raise last

    @staticmethod
    def _elements(response: httpx.Response) -> list[dict[str, Any]]:
        elements = response.json()["elements"]
        if not isinstance(elements, list):
            raise TypeError("`elements` non è una lista")
        return [e for e in elements if isinstance(e, dict)]


def _text(value: object, *, limit: int = _MAX_TEXT) -> str | None:
    if not isinstance(value, str):
        return None
    text = value.strip()
    return text if text and len(text) <= limit else None


def _coordinate(value: object) -> float:
    if isinstance(value, bool) or not isinstance(value, int | float):
        raise TypeError("coordinata non numerica")
    return float(value)


def _location(element: dict[str, Any]) -> GeoPoint:
    source = element if "lat" in element else element["center"]
    return GeoPoint(lat=_coordinate(source["lat"]), lon=_coordinate(source["lon"]))


def _address(tags: dict[str, Any]) -> str | None:
    street = _text(tags.get("addr:street"))
    if street is None:
        return None
    number = _text(tags.get("addr:housenumber"))
    city = _text(tags.get("addr:city"))
    line = f"{street} {number}" if number else street
    return f"{line}, {city}" if city else line


def parse_centre(element: dict[str, Any]) -> CollectionCentre:
    """Da un elemento Overpass a un centro. Solleva se manca ciò che serve (posizione, id)."""
    kind, ident = element["type"], element["id"]
    if kind not in _OSM_KINDS or isinstance(ident, bool) or not isinstance(ident, int):
        raise TypeError("elemento OSM non riconosciuto")
    tags = element.get("tags")
    tags = tags if isinstance(tags, dict) else {}
    raw_hours = _text(tags.get("opening_hours"), limit=_MAX_RAW_HOURS)
    return CollectionCentre(
        id=f"osm-{kind}-{ident}",
        name=_text(tags.get("name")) or DEFAULT_CENTRE_NAME,
        municipality_code=None,
        municipality_name=_text(tags.get("addr:city")),
        address=_address(tags),
        location=_location(element),
        opening_hours=parse_opening_hours(raw_hours),
        opening_hours_raw=raw_hours,
        source_name="OpenStreetMap",
        source_url=f"https://www.openstreetmap.org/{kind}/{ident}",
        verified_on=None,
    )


class OverpassCentreSource:
    """Implementa `CollectionCentreSource`: `amenity=recycling` + `recycling_type=centre`."""

    def __init__(
        self, client: OverpassClient, *, cache: TtlCache[list[CollectionCentre]] | None = None
    ) -> None:
        self._client = client
        self._cache = cache if cache is not None else TtlCache(ttl_s=CACHE_TTL_S)

    async def near(self, point: GeoPoint, radius_m: float) -> list[CollectionCentre]:
        centre = GeoPoint(
            round(point.lat, CENTRE_KEY_DECIMALS), round(point.lon, CENTRE_KEY_DECIMALS)
        )
        radius = int(radius_m)
        key = (centre.lat, centre.lon, radius)
        cached = self._cache.get(key)
        if cached is not None:
            found = cached[0]
        else:
            try:
                found = await self._fetch(centre, radius + SEARCH_MARGIN_M)
            except _FAILURES:
                logger.warning("Overpass: centri di raccolta non disponibili", exc_info=True)
                return []
            self._cache.put(key, found)
        return [c for c in found if c.location.distance_m(point) <= radius_m]

    async def _fetch(self, centre: GeoPoint, radius_m: int) -> list[CollectionCentre]:
        query = (
            "[out:json][timeout:10];\n"
            f'nwr["amenity"="recycling"]["recycling_type"="centre"]'
            f"(around:{radius_m},{centre.lat:.3f},{centre.lon:.3f});\n"
            "out center tags;"
        )
        centres: list[CollectionCentre] = []
        for element in await self._client.query(query):
            try:
                centres.append(parse_centre(element))
            except _FAILURES:
                logger.debug("Overpass: elemento scartato", exc_info=True)
        return centres


def _istat_code(value: object) -> str | None:
    code = _text(value)
    if code is None or not _ISTAT.fullmatch(code):
        return None
    return code.zfill(6)  # gli zeri iniziali si perdono spesso (es. "16018")


def parse_municipality(elements: list[dict[str, Any]]) -> Municipality | None:
    for element in elements:
        tags = element.get("tags")
        if not isinstance(tags, dict):
            continue
        code, name = _istat_code(tags.get("ref:ISTAT")), _text(tags.get("name"))
        if code is not None and name is not None:
            return Municipality(code=code, name=name)
    return None


class OverpassMunicipalityLocator:
    """Implementa `MunicipalityLocator` con `is_in` (area amministrativa di livello 8)."""

    def __init__(
        self, client: OverpassClient, *, cache: TtlCache[Municipality | None] | None = None
    ) -> None:
        self._client = client
        self._cache = cache if cache is not None else TtlCache(ttl_s=CACHE_TTL_S)

    async def locate(self, point: GeoPoint) -> Municipality | None:
        lat = round(point.lat, LOCALITY_KEY_DECIMALS)
        lon = round(point.lon, LOCALITY_KEY_DECIMALS)
        cached = self._cache.get((lat, lon))
        if cached is not None:
            return cached[0]
        query = (
            "[out:json][timeout:10];\n"
            f"is_in({lat:.4f},{lon:.4f})->.a;\n"
            'area.a["boundary"="administrative"]["admin_level"="8"];\n'
            "out tags;"
        )
        try:
            municipality = parse_municipality(await self._client.query(query))
        except _FAILURES:
            logger.warning("Overpass: Comune non determinabile", exc_info=True)
            return None
        self._cache.put((lat, lon), municipality)
        return municipality
