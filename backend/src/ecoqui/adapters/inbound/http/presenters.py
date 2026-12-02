"""Da `ReportView` (applicazione) a `ReportOut` (HTTP), con le regole di riservatezza.

- La posizione pubblica è `location.coarsened(3)`; quella esatta solo a Comune/admin e
  all'assegnatario.
- `reporter_id` e `assignee_id` sono visibili solo a Comune/admin; ai cittadini restano solo
  flag relativi a loro stessi (`is_mine`, `assigned_to_me`).
"""

from __future__ import annotations

from ecoqui.adapters.inbound.http.schemas import (
    AdviceOut,
    ClassificationOut,
    LocationOut,
    ReportOut,
)
from ecoqui.application.use_cases.reports import ReportView
from ecoqui.domain.reports.actor import Actor
from ecoqui.domain.reports.report import Report

PUBLIC_LOCATION_DECIMALS = 3
PHOTO_URL_PREFIX = "/v1/photos/"


def photo_url(key: str) -> str:
    return PHOTO_URL_PREFIX + key


def can_see_exact_location(report: Report, actor: Actor | None) -> bool:
    if actor is None:
        return False
    is_assignee = report.assignee is not None and report.assignee.user_id == actor.user_id
    return actor.is_authority or is_assignee


def to_report_out(view: ReportView, actor: Actor | None) -> ReportOut:
    report = view.report
    precise = can_see_exact_location(report, actor)
    point = report.location if precise else report.location.coarsened(PUBLIC_LOCATION_DECIMALS)
    is_authority = actor is not None and actor.is_authority
    user_id = actor.user_id if actor is not None else None
    c = report.classification
    advice = view.advice

    return ReportOut(
        id=report.id,
        status=report.status,
        location=LocationOut(lat=point.lat, lon=point.lon, precise=precise),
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
        reporter_id=report.reporter_id if is_authority else None,
        assignee_id=report.assignee.user_id if is_authority and report.assignee else None,
    )
