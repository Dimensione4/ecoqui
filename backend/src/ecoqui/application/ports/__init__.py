"""Porte (interfacce) che l'applicazione richiede al mondo esterno.

Gli adapter in `ecoqui.adapters` le implementano; i test usano i fake in memoria.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.reports.report import Report, ReportId, ReportStatus
from ecoqui.domain.reports.waste import Classification
from ecoqui.domain.shared.events import DomainEvent


class Clock(Protocol):
    def now(self) -> datetime: ...


class IdGenerator(Protocol):
    def new_report_id(self) -> ReportId: ...


class ReportRepository(Protocol):
    async def get(self, report_id: ReportId) -> Report | None: ...

    async def add(self, report: Report) -> None: ...

    async def save(self, report: Report) -> None:
        """Salva con controllo di versione: solleva ConcurrencyError se cambiato nel frattempo."""
        ...

    async def find_nearby(
        self,
        center: GeoPoint,
        radius_m: float,
        *,
        statuses: Sequence[ReportStatus] | None = None,
        limit: int = 100,
    ) -> list[Report]:
        """Segnalazioni vicine, per la ricerca PUBBLICA.

        Contratto di privacy: il filtro di distanza usa la posizione **arrotondata**
        (`GeoPoint.coarsened(PUBLIC_PRECISION_DECIMALS)`) e l'ordine è dalla più recente,
        mai per distanza esatta. Altrimenti la posizione esatta si ricava per trilaterazione.
        """
        ...


@dataclass(frozen=True, slots=True)
class StoredPhoto:
    key: str
    content_type: str
    width: int
    height: int


class PhotoStorage(Protocol):
    async def store(self, *, owner_id: str, data: bytes) -> StoredPhoto:
        """Valida, ripulisce (EXIF/GPS rimossi, ricodifica) e salva una foto."""
        ...

    async def read(self, key: str) -> bytes: ...

    async def delete(self, key: str) -> None:
        """Rimuove una foto (es. se la segnalazione non va a buon fine). Idempotente."""
        ...


class MunicipalityResolver(Protocol):
    """Trova il Comune (codice ISTAT) che contiene un punto, es. dai confini ISTAT."""

    async def resolve(self, point: GeoPoint) -> str | None: ...


class WasteClassifier(Protocol):
    """Riconosce il rifiuto da una o più foto. Implementazioni: AI vision, regole, fake."""

    async def classify(self, images: Sequence[bytes], *, hint: str = "") -> Classification: ...


class EnvironmentContext(Protocol):
    """Contesto territoriale (distanza da corsi d'acqua, scuole), es. da OpenStreetMap."""

    async def distance_to_water_m(self, point: GeoPoint) -> float | None: ...

    async def distance_to_school_m(self, point: GeoPoint) -> float | None: ...


class EventPublisher(Protocol):
    async def publish(self, events: Sequence[DomainEvent]) -> None: ...


class ConcurrencyError(Exception):
    """La segnalazione è stata modificata da qualcun altro: ricaricare e riprovare."""
