"""Implementazioni in memoria delle porte: per i test e per la modalità demo senza database."""

from __future__ import annotations

import copy
import itertools
from collections.abc import Collection, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime

from ecoqui.application.ports import ConcurrencyError, StoredPhoto
from ecoqui.domain.disposal.centres import CollectionCentre, Municipality
from ecoqui.domain.geo.point import PUBLIC_PRECISION_DECIMALS, GeoPoint
from ecoqui.domain.profiles.profile import PublicProfile
from ecoqui.domain.reports.report import Report, ReportId, ReportStatus
from ecoqui.domain.reports.waste import Classification, Packaging, Volume, WasteCategory
from ecoqui.domain.shared.errors import DomainValidationError
from ecoqui.domain.shared.events import DomainEvent


@dataclass
class FixedClock:
    current: datetime = field(default_factory=lambda: datetime(2026, 12, 2, 10, tzinfo=UTC))

    def now(self) -> datetime:
        return self.current


@dataclass
class SequentialIds:
    _counter: itertools.count[int] = field(default_factory=lambda: itertools.count(1))

    def new_report_id(self) -> ReportId:
        return ReportId(f"r-{next(self._counter)}")


@dataclass
class InMemoryReportRepository:
    _items: dict[str, Report] = field(default_factory=dict)

    async def get(self, report_id: ReportId) -> Report | None:
        found = self._items.get(report_id)
        return copy.deepcopy(found) if found is not None else None

    async def add(self, report: Report) -> None:
        self._items[report.id] = copy.deepcopy(report)

    async def save(self, report: Report) -> None:
        current = self._items.get(report.id)
        if current is None or current.version != report.version:
            raise ConcurrencyError(report.id)
        report.version += 1
        self._items[report.id] = copy.deepcopy(report)

    async def find_nearby(
        self,
        center: GeoPoint,
        radius_m: float,
        *,
        statuses: Sequence[ReportStatus] | None = None,
        limit: int = 100,
    ) -> list[Report]:
        # Contratto di privacy: distanza sulla posizione arrotondata, ordine per data.
        hits = [
            r
            for r in self._items.values()
            if r.location.coarsened(PUBLIC_PRECISION_DECIMALS).distance_m(center) <= radius_m
            and (statuses is None or r.status in statuses)
        ]
        hits.sort(key=lambda r: (r.submitted_at, r.id), reverse=True)
        return [copy.deepcopy(r) for r in hits[:limit]]


@dataclass
class InMemoryPhotoStorage:
    blobs: dict[str, bytes] = field(default_factory=dict)
    invalid_payload: bytes | None = None  # simula un file che non è un'immagine
    seq: int = 0

    async def store(self, *, owner_id: str, data: bytes) -> StoredPhoto:
        if self.invalid_payload is not None and data == self.invalid_payload:
            raise DomainValidationError("Non è un'immagine", code="photo.invalid")
        self.seq += 1
        key = f"photos/{owner_id}/{self.seq}.webp"
        self.blobs[key] = b"clean:" + data  # simula la ripulitura (EXIF/GPS rimossi)
        return StoredPhoto(key=key, content_type="image/webp", width=1, height=1)

    async def read(self, key: str) -> bytes:
        return self.blobs[key]

    async def delete(self, key: str) -> None:
        self.blobs.pop(key, None)


@dataclass
class FixedMunicipality:
    """Risolve ogni punto nello stesso Comune (default: Bariano, ISTAT 016018)."""

    code: str | None = "016018"

    async def resolve(self, point: GeoPoint) -> str | None:
        return self.code


@dataclass
class InMemoryProfileRepository:
    items: dict[str, PublicProfile] = field(default_factory=dict)
    lookups: list[frozenset[str]] = field(default_factory=list)  # una voce per interrogazione

    async def get_many(self, user_ids: Collection[str]) -> dict[str, PublicProfile]:
        self.lookups.append(frozenset(user_ids))
        return {u: self.items[u] for u in user_ids if u in self.items}

    async def save(self, profile: PublicProfile, *, now: datetime) -> None:
        self.items[profile.user_id] = profile


@dataclass
class FixedMunicipalityLocator:
    """Rileva sempre lo stesso Comune (o nessuno: `municipality=None`)."""

    municipality: Municipality | None = field(
        default_factory=lambda: Municipality(code="016018", name="Bariano")
    )

    async def locate(self, point: GeoPoint) -> Municipality | None:
        return self.municipality


@dataclass
class InMemoryCentreSource:
    """Fonte di centri in memoria. `fail=True` simula una fonte che si rompe."""

    centres: Sequence[CollectionCentre] = ()
    fail: bool = False

    async def near(self, point: GeoPoint, radius_m: float) -> list[CollectionCentre]:
        if self.fail:
            raise ConnectionError("fonte non raggiungibile")
        return [c for c in self.centres if c.location.distance_m(point) <= radius_m]


@dataclass
class StubClassifier:
    """Classificatore finto e deterministico. `fail=True` simula un provider AI irraggiungibile."""

    result: Classification = field(
        default_factory=lambda: Classification(
            category=WasteCategory.PLASTIC,
            confidence=0.9,
            volume=Volume.SMALL,
            packaging=Packaging.BAGGED,
            model_version="stub-1",
            summary="Rifiuti di plastica in sacchi abbandonati",
        )
    )
    fail: bool = False
    received: list[bytes] = field(default_factory=list)

    async def classify(self, images: Sequence[bytes], *, hint: str = "") -> Classification:
        self.received.extend(images)
        if self.fail:
            raise ConnectionError("provider AI non raggiungibile")
        return self.result


@dataclass
class StaticEnvironment:
    water_m: float | None = None
    school_m: float | None = None

    async def distance_to_water_m(self, point: GeoPoint) -> float | None:
        return self.water_m

    async def distance_to_school_m(self, point: GeoPoint) -> float | None:
        return self.school_m


@dataclass
class RecordingPublisher:
    published: list[DomainEvent] = field(default_factory=list)

    async def publish(self, events: Sequence[DomainEvent]) -> None:
        self.published.extend(events)
