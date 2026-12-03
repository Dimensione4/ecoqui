"""Casi d'uso sulle segnalazioni. Orchestrano porte e dominio, senza regole di business proprie."""

import contextlib
from collections.abc import Sequence
from dataclasses import dataclass

from ecoqui.application.ports import (
    Clock,
    EnvironmentContext,
    EventPublisher,
    IdGenerator,
    MunicipalityResolver,
    PhotoStorage,
    ReportRepository,
    StoredPhoto,
    WasteClassifier,
)
from ecoqui.domain.disposal.guide import DisposalAdvice, advise
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.reports.actor import Actor
from ecoqui.domain.reports.report import MAX_PHOTOS, Report, ReportId, ReportStatus
from ecoqui.domain.reports.waste import Packaging, Volume, WasteCategory
from ecoqui.domain.scoring.priority import PriorityInput, priority_score
from ecoqui.domain.shared.errors import DomainValidationError, NotFoundError

MAX_SEARCH_RADIUS_M = 25_000
# Sotto questa soglia il raggio diventerebbe uno strumento per localizzare con precisione.
MIN_SEARCH_RADIUS_M = 250


@dataclass(frozen=True, slots=True)
class ReportView:
    """Proiezione di lettura, pronta per gli adapter di ingresso."""

    report: Report
    priority: int | None
    advice: DisposalAdvice | None


@dataclass(slots=True)
class ReportService:
    reports: ReportRepository
    photos: PhotoStorage
    classifier: WasteClassifier
    environment: EnvironmentContext
    events: EventPublisher
    clock: Clock
    ids: IdGenerator
    municipalities: MunicipalityResolver

    async def submit(
        self,
        *,
        reporter: Actor,
        location: GeoPoint,
        images: Sequence[bytes],
        description: str,
        accuracy_m: float | None = None,
    ) -> ReportView:
        if not images:
            raise DomainValidationError("Serve almeno una foto", code="report.photo_required")
        if len(images) > MAX_PHOTOS:
            raise DomainValidationError(
                f"Al massimo {MAX_PHOTOS} foto", code="report.too_many_photos"
            )

        stored: list[StoredPhoto] = []
        try:
            for img in images:
                stored.append(await self.photos.store(owner_id=reporter.user_id, data=img))
            now = self.clock.now()
            report = Report.submit(
                report_id=self.ids.new_report_id(),
                reporter=reporter,
                location=location,
                photo_keys=tuple(p.key for p in stored),
                description=description,
                municipality_code=await self.municipalities.resolve(location),
                now=now,
                accuracy_m=accuracy_m,
            )
        except BaseException:
            await self._discard(stored)
            raise

        # La classificazione è un aiuto, non un requisito: se il provider AI è giù,
        # la segnalazione viene comunque registrata e finisce in revisione umana.
        # Al classificatore vanno le foto già ripulite (senza EXIF/GPS), mai l'upload originale.
        try:
            cleaned = [await self.photos.read(p.key) for p in stored]
            classification = await self.classifier.classify(cleaned, hint=report.description)
        except Exception:  # qualsiasi guasto esterno degrada con grazia
            classification = None
        if classification is not None:
            report.attach_classification(classification, now=now)

        try:
            await self.reports.add(report)
        except BaseException:
            await self._discard(stored)
            raise
        await self.events.publish(report.pull_events())
        return await self._view(report)

    async def confirm(self, *, report_id: ReportId, actor: Actor) -> ReportView:
        report = await self._load(report_id)
        report.confirm(actor, now=self.clock.now())
        return await self._commit(report)

    async def take_charge(self, *, report_id: ReportId, actor: Actor) -> ReportView:
        report = await self._load(report_id)
        report.take_charge(actor, now=self.clock.now())
        return await self._commit(report)

    async def mark_cleaned(
        self, *, report_id: ReportId, actor: Actor, after_image: bytes
    ) -> ReportView:
        report = await self._load(report_id)
        report.ensure_can_mark_cleaned(actor)  # prima i permessi, poi il disco
        stored = await self.photos.store(owner_id=actor.user_id, data=after_image)
        try:
            report.mark_cleaned(actor, after_photo_key=stored.key, now=self.clock.now())
            return await self._commit(report)
        except BaseException:
            await self._discard([stored])
            raise

    async def release(self, *, report_id: ReportId, actor: Actor) -> ReportView:
        report = await self._load(report_id)
        report.release(actor, now=self.clock.now())
        return await self._commit(report)

    async def review_classification(
        self,
        *,
        report_id: ReportId,
        actor: Actor,
        category: WasteCategory,
        volume: Volume,
        packaging: Packaging,
        summary: str | None = None,
    ) -> ReportView:
        report = await self._load(report_id)
        report.review_classification(
            actor,
            category=category,
            volume=volume,
            packaging=packaging,
            now=self.clock.now(),
            summary=summary,
        )
        return await self._commit(report)

    async def close(self, *, report_id: ReportId, actor: Actor) -> ReportView:
        report = await self._load(report_id)
        report.close(actor, now=self.clock.now())
        return await self._commit(report)

    async def reject(self, *, report_id: ReportId, actor: Actor, reason: str) -> ReportView:
        report = await self._load(report_id)
        report.reject(actor, reason=reason, now=self.clock.now())
        return await self._commit(report)

    async def get(self, report_id: ReportId) -> ReportView:
        return await self._view(await self._load(report_id))

    async def nearby(
        self,
        *,
        center: GeoPoint,
        radius_m: float,
        statuses: Sequence[ReportStatus] | None = None,
        limit: int = 100,
    ) -> list[ReportView]:
        if not MIN_SEARCH_RADIUS_M <= radius_m <= MAX_SEARCH_RADIUS_M:
            raise DomainValidationError("Raggio di ricerca non valido", code="search.radius")
        limit = max(1, min(limit, 200))
        found = await self.reports.find_nearby(center, radius_m, statuses=statuses, limit=limit)
        return [await self._view(r) for r in found]

    # ── interni ────────────────────────────────────────────────────────────
    async def _discard(self, photos: Sequence[StoredPhoto]) -> None:
        for photo in photos:
            # La pulizia non deve mascherare l'errore originale.
            with contextlib.suppress(Exception):
                await self.photos.delete(photo.key)

    async def _load(self, report_id: ReportId) -> Report:
        report = await self.reports.get(report_id)
        if report is None:
            raise NotFoundError("Segnalazione non trovata", code="report.not_found")
        return report

    async def _commit(self, report: Report) -> ReportView:
        await self.reports.save(report)
        await self.events.publish(report.pull_events())
        return await self._view(report)

    async def _view(self, report: Report) -> ReportView:
        c = report.classification
        if c is None:
            return ReportView(report=report, priority=None, advice=None)
        data = PriorityInput(
            category=c.category,
            volume=c.volume,
            confirmations=len(report.confirmed_by),
            near_water_m=await self.environment.distance_to_water_m(report.location),
            near_school_m=await self.environment.distance_to_school_m(report.location),
            submitted_at=report.submitted_at,
        )
        return ReportView(
            report=report,
            priority=priority_score(data, now=self.clock.now()),
            advice=advise(c.category, c.volume, c.packaging),
        )
