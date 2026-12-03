"""Porte (interfacce) che l'applicazione richiede al mondo esterno.

Gli adapter in `ecoqui.adapters` le implementano; i test usano i fake in memoria.
"""

from collections.abc import Collection, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

from ecoqui.domain.disposal.centres import CollectionCentre, Municipality
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.profiles.profile import PublicProfile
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

        Contratto: il filtro di distanza usa la posizione **pubblica**
        (`GeoPoint.coarsened(PUBLIC_PRECISION_DECIMALS)`, 5 decimali = ~1 m) e l'ordine è dalla
        più recente, non per distanza. Il pin è preciso per tutti per scelta di prodotto; si
        mantiene la separazione `location` / `location_public` per poter cambiare la precisione
        senza toccare la ricerca.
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


class CollectionCentreSource(Protocol):
    """Fonte di centri di raccolta (registro curato, OpenStreetMap...)."""

    async def near(self, point: GeoPoint, radius_m: float) -> list[CollectionCentre]:
        """Centri entro `radius_m` metri (anche poco oltre). Mai eccezioni: al limite `[]`."""
        ...


class MunicipalityLocator(Protocol):
    """Dice in quale Comune cade un punto, con nome e codice ISTAT (per le letture pubbliche)."""

    async def locate(self, point: GeoPoint) -> Municipality | None:
        """Mai eccezioni: se il Comune non si trova (o il servizio non risponde) `None`."""
        ...


class ProfileRepository(Protocol):
    async def get_many(self, user_ids: Collection[str]) -> dict[str, PublicProfile]:
        """Profili degli utenti indicati, in una sola interrogazione (mancano quelli senza)."""
        ...

    async def save(self, profile: PublicProfile, *, now: datetime) -> None:
        """Crea o sostituisce il profilo di quell'utente."""
        ...


class EventPublisher(Protocol):
    async def publish(self, events: Sequence[DomainEvent]) -> None: ...


class ConcurrencyError(Exception):
    """La segnalazione è stata modificata da qualcun altro: ricaricare e riprovare."""
