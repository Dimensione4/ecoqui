"""Aggregato Segnalazione (Report).

Tutte le regole sul ciclo di vita vivono qui, non nei controller né nel database.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum
from typing import NewType

from ecoqui.domain.disposal.guide import advise
from ecoqui.domain.geo.point import GeoPoint, validate_accuracy_m
from ecoqui.domain.reports.actor import Actor, validate_municipality_code
from ecoqui.domain.reports.events import (
    ReportClassified,
    ReportCleaned,
    ReportClosed,
    ReportConfirmed,
    ReportRejected,
    ReportReleased,
    ReportSubmitted,
    ReportTakenInCharge,
    ReportVerified,
)
from ecoqui.domain.reports.waste import (
    Classification,
    Packaging,
    Volume,
    WasteCategory,
    normalize_summary,
)
from ecoqui.domain.shared.errors import DomainRuleViolation, DomainValidationError
from ecoqui.domain.shared.events import DomainEvent, EventRecorder

ReportId = NewType("ReportId", str)

MAX_PHOTOS = 5
MAX_DESCRIPTION = 1000
MAX_REASON = 500
COMMUNITY_CONFIRMATIONS_TO_VERIFY = 3


class ReportStatus(StrEnum):
    SUBMITTED = "submitted"  # segnalata
    VERIFIED = "verified"  # verificata (community o Comune)
    IN_PROGRESS = "in_progress"  # presa in carico
    CLEANED = "cleaned"  # ripulita, in attesa di chiusura
    CLOSED = "closed"  # chiusa
    REJECTED = "rejected"  # respinta

    @property
    def is_terminal(self) -> bool:
        return self in (ReportStatus.CLOSED, ReportStatus.REJECTED)


@dataclass(slots=True, eq=False)
class Report(EventRecorder):
    id: ReportId
    reporter_id: str
    location: GeoPoint
    photo_keys: tuple[str, ...]
    description: str
    municipality_code: str | None
    status: ReportStatus
    submitted_at: datetime
    updated_at: datetime
    classification: Classification | None = None
    confirmed_by: frozenset[str] = frozenset()
    assignee: Actor | None = None
    after_photo_key: str | None = None
    cleaned_at: datetime | None = None
    rejection_reason: str | None = None
    accuracy_m: float | None = None  # precisione del GPS al momento della segnalazione
    version: int = 0  # concorrenza ottimistica, gestita dal repository
    _events: list[DomainEvent] = field(default_factory=list, repr=False)

    # ── creazione ──────────────────────────────────────────────────────────
    @classmethod
    def submit(
        cls,
        *,
        report_id: ReportId,
        reporter: Actor,
        location: GeoPoint,
        photo_keys: tuple[str, ...],
        description: str,
        municipality_code: str | None,
        now: datetime,
        accuracy_m: float | None = None,
    ) -> Report:
        _require_aware(now)
        validate_municipality_code(municipality_code)
        accuracy = validate_accuracy_m(accuracy_m)
        if not photo_keys:
            raise DomainValidationError("Serve almeno una foto", code="report.photo_required")
        if len(photo_keys) > MAX_PHOTOS:
            raise DomainValidationError(
                f"Al massimo {MAX_PHOTOS} foto", code="report.too_many_photos"
            )
        text = description.strip()
        if len(text) > MAX_DESCRIPTION:
            raise DomainValidationError("Descrizione troppo lunga", code="report.description")
        report = cls(
            id=report_id,
            reporter_id=reporter.user_id,
            location=location,
            photo_keys=tuple(photo_keys),
            description=text,
            municipality_code=municipality_code,
            status=ReportStatus.SUBMITTED,
            submitted_at=now,
            updated_at=now,
            accuracy_m=accuracy,
        )
        report._record(
            ReportSubmitted(occurred_at=now, report_id=report_id, reporter_id=reporter.user_id)
        )
        return report

    # ── classificazione ────────────────────────────────────────────────────
    @property
    def needs_human_review(self) -> bool:
        return self.classification is None or self.classification.needs_human_review

    @property
    def is_hazardous(self) -> bool:
        return self.classification is not None and self.classification.category.is_hazardous

    def attach_classification(self, classification: Classification, *, now: datetime) -> None:
        self._ensure_open()
        # Una revisione umana non viene mai sovrascritta da una successiva stima automatica.
        already_reviewed = self.classification is not None and self.classification.by_human
        if already_reviewed and not classification.by_human:
            raise DomainRuleViolation(
                "Classificazione già rivista da una persona", code="report.human_reviewed"
            )
        self.classification = classification
        self._touch(now)
        self._record(
            ReportClassified(
                occurred_at=now,
                report_id=self.id,
                category=classification.category,
                needs_human_review=classification.needs_human_review,
            )
        )

    # ── verifica ───────────────────────────────────────────────────────────
    def confirm(self, actor: Actor, *, now: datetime) -> None:
        if self.status is not ReportStatus.SUBMITTED:
            raise DomainRuleViolation("Segnalazione già verificata", code="report.not_submitted")
        if actor.user_id == self.reporter_id:
            raise DomainRuleViolation(
                "Non puoi confermare la tua segnalazione", code="report.self_confirm"
            )
        if actor.user_id in self.confirmed_by:
            raise DomainRuleViolation("Hai già confermato", code="report.already_confirmed")
        if actor.is_authority:
            self._ensure_governed_by(actor)

        self.confirmed_by = self.confirmed_by | {actor.user_id}
        self._touch(now)
        self._record(ReportConfirmed(occurred_at=now, report_id=self.id, by_user_id=actor.user_id))

        if actor.is_authority or len(self.confirmed_by) >= COMMUNITY_CONFIRMATIONS_TO_VERIFY:
            self.status = ReportStatus.VERIFIED
            self._record(ReportVerified(occurred_at=now, report_id=self.id))

    # ── pulizia ────────────────────────────────────────────────────────────
    def take_charge(self, actor: Actor, *, now: datetime) -> None:
        if self.status is not ReportStatus.VERIFIED:
            raise DomainRuleViolation(
                "Si può prendere in carico solo una segnalazione verificata",
                code="report.not_verified",
            )
        if actor.is_authority:
            self._ensure_governed_by(actor)
        else:
            self._ensure_citizen_can_handle()
        self.assignee = actor
        self.status = ReportStatus.IN_PROGRESS
        self._touch(now)
        self._record(
            ReportTakenInCharge(occurred_at=now, report_id=self.id, assignee_id=actor.user_id)
        )

    def ensure_can_mark_cleaned(self, actor: Actor) -> None:
        """Controllo da fare *prima* di caricare la foto del "dopo" (niente file orfani)."""
        if self.status is not ReportStatus.IN_PROGRESS:
            raise DomainRuleViolation(
                "La segnalazione non è in carico", code="report.not_in_progress"
            )
        is_assignee = self.assignee is not None and actor.user_id == self.assignee.user_id
        if not is_assignee and not actor.governs(self.municipality_code):
            raise DomainRuleViolation(
                "Solo chi l'ha presa in carico può segnarla come ripulita",
                code="report.not_assignee",
            )

    def mark_cleaned(self, actor: Actor, *, after_photo_key: str, now: datetime) -> None:
        self.ensure_can_mark_cleaned(actor)
        if not after_photo_key.strip():
            raise DomainValidationError(
                "Serve la foto del luogo ripulito", code="report.after_photo_required"
            )
        self.after_photo_key = after_photo_key
        self.cleaned_at = now
        self.status = ReportStatus.CLEANED
        self._touch(now)
        self._record(ReportCleaned(occurred_at=now, report_id=self.id, cleaned_by_id=actor.user_id))

    def release(self, actor: Actor, *, now: datetime) -> None:
        """Rilascia l'incarico: lo fa chi l'ha preso o il Comune (es. incarico abbandonato)."""
        if self.status is not ReportStatus.IN_PROGRESS or self.assignee is None:
            raise DomainRuleViolation(
                "La segnalazione non è in carico", code="report.not_in_progress"
            )
        if actor.user_id != self.assignee.user_id and not actor.governs(self.municipality_code):
            raise DomainRuleViolation(
                "Non puoi rilasciare questo incarico", code="report.not_assignee"
            )
        previous = self.assignee
        self.assignee = None
        self.status = ReportStatus.VERIFIED
        self._touch(now)
        self._record(
            ReportReleased(
                occurred_at=now, report_id=self.id, previous_assignee_id=previous.user_id
            )
        )

    def review_classification(
        self,
        actor: Actor,
        *,
        category: WasteCategory,
        volume: Volume,
        packaging: Packaging,
        now: datetime,
        summary: str | None = None,
    ) -> None:
        """Il Comune corregge o conferma la classificazione: vale più dell'AI.

        La frase di sintesi dell'AI resta, salvo che il Comune ne fornisca una sua.
        """
        self._ensure_governed_by(actor)
        labels = self.classification.labels if self.classification is not None else ()
        previous_summary = self.classification.summary if self.classification is not None else None
        self.attach_classification(
            Classification(
                category=category,
                confidence=1.0,
                volume=volume,
                packaging=packaging,
                model_version=f"human:{actor.user_id}",
                labels=labels,
                by_human=True,
                summary=normalize_summary(summary) or previous_summary,
            ),
            now=now,
        )

    def close(self, actor: Actor, *, now: datetime) -> None:
        self._ensure_governed_by(actor)
        if self.status is not ReportStatus.CLEANED:
            raise DomainRuleViolation("Non ancora ripulita", code="report.not_cleaned")
        self.status = ReportStatus.CLOSED
        self._touch(now)
        self._record(ReportClosed(occurred_at=now, report_id=self.id))

    def reject(self, actor: Actor, *, reason: str, now: datetime) -> None:
        self._ensure_governed_by(actor)
        self._ensure_open()
        text = reason.strip()
        if not text or len(text) > MAX_REASON:
            raise DomainValidationError("Motivazione non valida", code="report.reason")
        self.rejection_reason = text
        self.status = ReportStatus.REJECTED
        self._touch(now)
        self._record(ReportRejected(occurred_at=now, report_id=self.id, reason=text))

    # ── interni ────────────────────────────────────────────────────────────
    def _ensure_governed_by(self, actor: Actor) -> None:
        if not actor.governs(self.municipality_code):
            code = (
                "report.authority_only" if not actor.is_authority else "report.other_municipality"
            )
            raise DomainRuleViolation("Operazione riservata al Comune competente", code=code)

    def _ensure_citizen_can_handle(self) -> None:
        """Un volontario interviene solo su rifiuti classificati, rivisti e senza rischi."""
        c = self.classification
        if c is None or c.needs_human_review:
            raise DomainRuleViolation(
                "Prima serve una classificazione verificata", code="report.needs_review"
            )
        if not advise(c.category, c.volume, c.packaging).citizen_can_handle:
            raise DomainRuleViolation(
                "Questo rifiuto lo gestisce il Comune", code="report.authority_only"
            )

    def _ensure_open(self) -> None:
        if self.status.is_terminal:
            raise DomainRuleViolation("Segnalazione chiusa", code="report.terminal")

    def _touch(self, now: datetime) -> None:
        _require_aware(now)
        self.updated_at = now


def _require_aware(moment: datetime) -> None:
    if moment.tzinfo is None:
        raise DomainValidationError("Data senza fuso orario", code="time.naive")
