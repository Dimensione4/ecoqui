"""Registro curato dei centri di raccolta: un file JSON versionato dentro il pacchetto."""

from __future__ import annotations

import json
from collections.abc import Iterable
from datetime import date, time
from importlib import resources
from typing import Any

from ecoqui.domain.disposal.centres import CollectionCentre, OpeningInterval
from ecoqui.domain.geo.point import GeoPoint

REGISTRY_PACKAGE = "ecoqui.adapters.outbound.disposal"
REGISTRY_FILE = "registry.json"


def load_registry() -> list[CollectionCentre]:
    """Legge `registry.json` dal pacchetto. Un file malformato è un errore di rilascio: solleva."""
    text = resources.files(REGISTRY_PACKAGE).joinpath(REGISTRY_FILE).read_text(encoding="utf-8")
    return [_centre(entry) for entry in json.loads(text)["centres"]]


def _centre(entry: dict[str, Any]) -> CollectionCentre:
    verified_on = entry.get("verified_on")
    return CollectionCentre(
        id=entry["id"],
        name=entry["name"],
        municipality_code=entry.get("municipality_code"),
        municipality_name=entry.get("municipality_name"),
        address=entry.get("address"),
        location=GeoPoint(lat=entry["lat"], lon=entry["lon"]),
        opening_hours=tuple(
            OpeningInterval(
                weekday=i["weekday"],
                opens=time.fromisoformat(i["opens"]),
                closes=time.fromisoformat(i["closes"]),
            )
            for i in entry.get("opening_hours", [])
        ),
        opening_hours_raw=entry.get("opening_hours_raw"),
        source_name=entry["source_name"],
        source_url=entry.get("source_url"),
        verified_on=date.fromisoformat(verified_on) if verified_on else None,
    )


class RegistryCentreSource:
    """Implementa `CollectionCentreSource` con le voci del registro curato."""

    def __init__(self, centres: Iterable[CollectionCentre] | None = None) -> None:
        self._centres = tuple(load_registry() if centres is None else centres)

    async def near(self, point: GeoPoint, radius_m: float) -> list[CollectionCentre]:
        return [c for c in self._centres if c.location.distance_m(point) <= radius_m]
