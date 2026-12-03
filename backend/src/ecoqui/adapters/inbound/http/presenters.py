"""Da `ReportView` (applicazione) a `ReportOut` (HTTP), con le regole di riservatezza.

- La posizione pubblica è `location.coarsened(5)` (~1 m: il pin è preciso per tutti); quella
  non arrotondata solo al Comune competente (o admin) e all'assegnatario, quest'ultimo solo
  finché la segnalazione è in corso.
- `reporter` (nome scelto e avatar) è pubblico. `reporter_id` e `assignee_id` sono visibili solo
  al Comune competente (o admin); agli altri restano solo flag relativi a loro stessi
  (`is_mine`, `assigned_to_me`).
"""

from __future__ import annotations

from collections.abc import Mapping

from ecoqui.adapters.inbound.http.schemas import (
    AdviceOut,
    ClassificationOut,
    LocationOut,
    ReporterOut,
    ReportOut,
)
from ecoqui.application.use_cases.reports import ReportView
from ecoqui.domain.geo.point import PUBLIC_PRECISION_DECIMALS
from ecoqui.domain.profiles.profile import PublicProfile
from ecoqui.domain.reports.actor import Actor
from ecoqui.domain.reports.report import Report, ReportStatus

PUBLIC_LOCATION_DECIMALS = PUBLIC_PRECISION_DECIMALS
PHOTO_URL_PREFIX = "/v1/photos/"


def photo_url(key: str) -> str:
    return PHOTO_URL_PREFIX + key


def governs(report: Report, actor: Actor | None) -> bool:
    """Chi agisce come autorità su QUESTA segnalazione (il proprio Comune, o un admin)."""
    return actor is not None and actor.governs(report.municipality_code)


def is_visible_to(report: Report, actor: Actor | None) -> bool:
    """Le segnalazioni respinte le vede solo il Comune competente (testo e foto incluse)."""
    return report.status is not ReportStatus.REJECTED or governs(report, actor)


def can_see_exact_location(report: Report, actor: Actor | None) -> bool:
    """Posizione esatta: Comune competente, oppure l'assegnatario finché lavora sul posto."""
    if actor is None:
        return False
    if governs(report, actor):
        return True
    return (
        report.status is ReportStatus.IN_PROGRESS
        and report.assignee is not None
        and report.assignee.user_id == actor.user_id
    )


def reporter_out(report: Report, profiles: Mapping[str, PublicProfile] | None) -> ReporterOut:
    """La firma di chi ha segnalato; senza profilo: "Un cittadino" con l'avatar predefinito."""
    profile = (profiles or {}).get(report.reporter_id) or PublicProfile(report.reporter_id)
    return ReporterOut(display_name=profile.shown_name, avatar=profile.avatar)


def to_report_out(
    view: ReportView, actor: Actor | None, profiles: Mapping[str, PublicProfile] | None = None
) -> ReportOut:
    report = view.report
    precise = can_see_exact_location(report, actor)
    point = report.location if precise else report.location.coarsened(PUBLIC_LOCATION_DECIMALS)
    is_governing = governs(report, actor)
    user_id = actor.user_id if actor is not None else None
    c = report.classification
    advice = view.advice

    return ReportOut(
        id=report.id,
        status=report.status,
        reporter=reporter_out(report, profiles),
        location=LocationOut(lat=point.lat, lon=point.lon, precise=precise),
        accuracy_m=report.accuracy_m,
        description=report.description,
        photo_urls=[photo_url(k) for k in report.photo_keys],
        after_photo_url=photo_url(report.after_photo_key) if report.after_photo_key else None,
        classification=(
            ClassificationOut(
                category=c.category,
                confidence=c.confidence,
                volume=c.volume,
                packaging=c.packaging,
                labels=list(c.labels),
                by_human=c.by_human,
                needs_human_review=c.needs_human_review,
                model_version=c.model_version,
                summary=c.summary,
            )
            if c is not None
            else None
        ),
        needs_human_review=report.needs_human_review,
        is_hazardous=report.is_hazardous,
        priority=view.priority,
        advice=(
            AdviceOut(
                destination=advice.destination,
                citizen_can_handle=advice.citizen_can_handle,
                i18n_key=advice.i18n_key,
                safety_notes=list(advice.safety_notes),
            )
            if advice is not None
            else None
        ),
        confirmations=len(report.confirmed_by),
        submitted_at=report.submitted_at,
        updated_at=report.updated_at,
        cleaned_at=report.cleaned_at,
        rejection_reason=report.rejection_reason,
        is_mine=user_id is not None and user_id == report.reporter_id,
        confirmed_by_me=user_id is not None and user_id in report.confirmed_by,
        assigned_to_me=(
            user_id is not None
            and report.assignee is not None
            and report.assignee.user_id == user_id
        ),
        reporter_id=report.reporter_id if is_governing else None,
        assignee_id=report.assignee.user_id if is_governing and report.assignee else None,
    )
