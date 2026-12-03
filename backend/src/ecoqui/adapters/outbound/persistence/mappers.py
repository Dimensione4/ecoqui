"""Traduzione esplicita dominio <-> righe SQL. Nessuna magia, nessun ORM nel dominio."""

from __future__ import annotations

from typing import Any

from geoalchemy2 import WKTElement

from ecoqui.adapters.outbound.persistence.ewkb import parse_point
from ecoqui.adapters.outbound.persistence.models import ReportRow
from ecoqui.domain.geo.point import PUBLIC_PRECISION_DECIMALS, GeoPoint
from ecoqui.domain.reports.actor import Actor, Role
from ecoqui.domain.reports.report import Report, ReportId, ReportStatus
from ecoqui.domain.reports.waste import Classification, Packaging, Volume, WasteCategory

SRID = 4326


def to_wkt(point: GeoPoint) -> WKTElement:
    """Punto in WKT: l'ordine è `lon lat` (x y), al contrario di come lo scriviamo di solito."""
    return WKTElement(f"POINT({point.lon!r} {point.lat!r})", srid=SRID)


def to_updatable_values(report: Report) -> dict[str, Any]:
    """Colonne modificabili di una segnalazione (esclusi `id` e `version`)."""
    c = report.classification
    a = report.assignee
    return {
        "reporter_id": report.reporter_id,
        "location": to_wkt(report.location),
        "municipality_code": report.municipality_code,
        "photo_keys": list(report.photo_keys),
        "description": report.description,
        "status": report.status.value,
        "submitted_at": report.submitted_at,
        "updated_at": report.updated_at,
        "category": c.category.value if c else None,
        "confidence": c.confidence if c else None,
        "volume": c.volume.value if c else None,
        "packaging": c.packaging.value if c else None,
        "model_version": c.model_version if c else None,
        "labels": list(c.labels) if c else [],
        "by_human": c.by_human if c else False,
        "summary": c.summary if c else None,
        "confirmed_by": sorted(report.confirmed_by),
        "assignee_id": a.user_id if a else None,
        "assignee_role": a.role.value if a else None,
        "assignee_municipality_code": a.municipality_code if a else None,
        "after_photo_key": report.after_photo_key,
        "cleaned_at": report.cleaned_at,
        "rejection_reason": report.rejection_reason,
    }


def to_row(report: Report) -> ReportRow:
    return ReportRow(
        id=report.id,
        version=report.version,
        accuracy_m=report.accuracy_m,  # immutabile: non è tra le colonne aggiornabili
        # Calcolata una volta sola: la posizione di una segnalazione non cambia.
        location_public=to_wkt(report.location.coarsened(PUBLIC_PRECISION_DECIMALS)),
        **to_updatable_values(report),
    )


def to_domain(row: ReportRow) -> Report:
    lon, lat = parse_point(row.location.data)
    return Report(
        id=ReportId(row.id),
        reporter_id=row.reporter_id,
        location=GeoPoint(lat=lat, lon=lon),
        photo_keys=tuple(row.photo_keys),
        description=row.description,
        municipality_code=row.municipality_code,
        status=ReportStatus(row.status),
        submitted_at=row.submitted_at,
        updated_at=row.updated_at,
        classification=_classification(row),
        confirmed_by=frozenset(row.confirmed_by),
        assignee=_assignee(row),
        after_photo_key=row.after_photo_key,
        cleaned_at=row.cleaned_at,
        rejection_reason=row.rejection_reason,
        accuracy_m=row.accuracy_m,
        version=row.version,
    )


def _classification(row: ReportRow) -> Classification | None:
    if (
        row.category is None
        or row.confidence is None
        or row.volume is None
        or row.packaging is None
        or row.model_version is None
    ):
        return None
    return Classification(
        category=WasteCategory(row.category),
        confidence=row.confidence,
        volume=Volume(row.volume),
        packaging=Packaging(row.packaging),
        model_version=row.model_version,
        labels=tuple(row.labels),
        by_human=row.by_human,
        summary=row.summary,
    )


def _assignee(row: ReportRow) -> Actor | None:
    if row.assignee_id is None or row.assignee_role is None:
        return None
    return Actor(
        user_id=row.assignee_id,
        role=Role(row.assignee_role),
        municipality_code=row.assignee_municipality_code,
    )
