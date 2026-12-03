"""Endpoint `/v1/reports`. Letture pubbliche, scritture autenticate."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Path, Query, Response, UploadFile

from ecoqui.adapters.inbound.http.deps import (
    Deps,
    HttpDependencies,
    current_actor,
    enforce_nearby_limit,
    enforce_read_limit,
    enforce_write_limit,
    optional_actor,
)
from ecoqui.adapters.inbound.http.presenters import is_visible_to, to_report_out
from ecoqui.adapters.inbound.http.schemas import ClassificationIn, NearbyOut, RejectIn, ReportOut
from ecoqui.application.use_cases.reports import (
    MAX_SEARCH_RADIUS_M,
    MIN_SEARCH_RADIUS_M,
    ReportView,
)
from ecoqui.domain.geo.point import MAX_ACCURACY_M, GeoPoint
from ecoqui.domain.reports.actor import Actor
from ecoqui.domain.reports.report import MAX_DESCRIPTION, MAX_PHOTOS, ReportId, ReportStatus
from ecoqui.domain.shared.errors import DomainValidationError, NotFoundError

router = APIRouter(prefix="/v1/reports", tags=["segnalazioni"])

CurrentActor = Annotated[Actor, Depends(current_actor)]
MaybeActor = Annotated[Actor | None, Depends(optional_actor)]
ReportIdPath = Annotated[str, Path(min_length=1, max_length=64)]
_WRITE = [Depends(enforce_write_limit)]


async def _read_upload(file: UploadFile, limit: int) -> bytes:
    """Legge al massimo `limit` byte: un file più grande viene rifiutato senza caricarlo tutto."""
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise DomainValidationError(
            f"Foto troppo grande (massimo {limit // (1024 * 1024)} MB)", code="photo.too_large"
        )
    return data


async def _present(view: ReportView, actor: Actor | None, deps: HttpDependencies) -> ReportOut:
    profiles = await deps.profiles.for_users({view.report.reporter_id})
    return to_report_out(view, actor, profiles)


# ── scritture ──────────────────────────────────────────────────────────────
@router.post("", status_code=201, response_model=ReportOut, dependencies=_WRITE)
async def submit_report(
    response: Response,
    actor: CurrentActor,
    deps: Deps,
    lat: Annotated[float, Form(ge=-90, le=90)],
    lon: Annotated[float, Form(ge=-180, le=180)],
    photos: Annotated[list[UploadFile], File(description="Da 1 a 5 foto")],
    description: Annotated[str, Form(max_length=MAX_DESCRIPTION)] = "",
    accuracy_m: Annotated[float | None, Form(gt=0, le=MAX_ACCURACY_M)] = None,
) -> ReportOut:
    """Crea una segnalazione con la posizione, da 1 a 5 foto e, se nota, la precisione del GPS."""
    if not 1 <= len(photos) <= MAX_PHOTOS:
        raise DomainValidationError(f"Servono da 1 a {MAX_PHOTOS} foto", code="report.photos_count")
    images = [await _read_upload(p, deps.max_upload_bytes) for p in photos]
    view = await deps.service.submit(
        reporter=actor,
        location=GeoPoint(lat=lat, lon=lon),
        images=images,
        description=description,
        accuracy_m=accuracy_m,
    )
    response.headers["Location"] = f"/v1/reports/{view.report.id}"
    return await _present(view, actor, deps)


@router.post("/{report_id}/confirm", response_model=ReportOut, dependencies=_WRITE)
async def confirm_report(report_id: ReportIdPath, actor: CurrentActor, deps: Deps) -> ReportOut:
    """Conferma che il rifiuto è davvero lì (non vale per la propria segnalazione)."""
    view = await deps.service.confirm(report_id=ReportId(report_id), actor=actor)
    return await _present(view, actor, deps)


@router.post("/{report_id}/take-charge", response_model=ReportOut, dependencies=_WRITE)
async def take_charge(report_id: ReportIdPath, actor: CurrentActor, deps: Deps) -> ReportOut:
    """Prende in carico la pulizia di una segnalazione verificata."""
    view = await deps.service.take_charge(report_id=ReportId(report_id), actor=actor)
    return await _present(view, actor, deps)


@router.post("/{report_id}/cleaned", response_model=ReportOut, dependencies=_WRITE)
async def mark_cleaned(
    report_id: ReportIdPath,
    actor: CurrentActor,
    deps: Deps,
    photo: Annotated[UploadFile, File(description="Foto del luogo ripulito")],
) -> ReportOut:
    """Segna la segnalazione come ripulita, con la foto del dopo."""
    image = await _read_upload(photo, deps.max_upload_bytes)
    view = await deps.service.mark_cleaned(
        report_id=ReportId(report_id), actor=actor, after_image=image
    )
    return await _present(view, actor, deps)


@router.post("/{report_id}/release", response_model=ReportOut, dependencies=_WRITE)
async def release_report(report_id: ReportIdPath, actor: CurrentActor, deps: Deps) -> ReportOut:
    """Rilascia l'incarico (chi l'ha preso o il Comune): la segnalazione torna verificata."""
    view = await deps.service.release(report_id=ReportId(report_id), actor=actor)
    return await _present(view, actor, deps)


@router.post("/{report_id}/classification", response_model=ReportOut, dependencies=_WRITE)
async def review_classification(
    report_id: ReportIdPath, body: ClassificationIn, actor: CurrentActor, deps: Deps
) -> ReportOut:
    """Il Comune competente corregge o conferma la classificazione (vale più dell'AI)."""
    view = await deps.service.review_classification(
        report_id=ReportId(report_id),
        actor=actor,
        category=body.category,
        volume=body.volume,
        packaging=body.packaging,
        summary=body.summary,
    )
    return await _present(view, actor, deps)


@router.post("/{report_id}/close", response_model=ReportOut, dependencies=_WRITE)
async def close_report(report_id: ReportIdPath, actor: CurrentActor, deps: Deps) -> ReportOut:
    """Chiude la segnalazione (solo Comune)."""
    view = await deps.service.close(report_id=ReportId(report_id), actor=actor)
    return await _present(view, actor, deps)


@router.post("/{report_id}/reject", response_model=ReportOut, dependencies=_WRITE)
async def reject_report(
    report_id: ReportIdPath, body: RejectIn, actor: CurrentActor, deps: Deps
) -> ReportOut:
    """Respinge la segnalazione con una motivazione (solo Comune)."""
    view = await deps.service.reject(report_id=ReportId(report_id), actor=actor, reason=body.reason)
    return await _present(view, actor, deps)


# ── letture pubbliche ──────────────────────────────────────────────────────
# `/nearby` va dichiarata prima di `/{report_id}`, altrimenti "nearby" sarebbe preso per un id.
@router.get(
    "/nearby",
    response_model=NearbyOut,
    dependencies=[Depends(enforce_nearby_limit), Depends(enforce_read_limit)],
)
async def nearby_reports(
    actor: MaybeActor,
    deps: Deps,
    lat: Annotated[float, Query(ge=-90, le=90)],
    lon: Annotated[float, Query(ge=-180, le=180)],
    radius_m: Annotated[float, Query(ge=MIN_SEARCH_RADIUS_M, le=MAX_SEARCH_RADIUS_M)] = 1000,
    status: Annotated[list[ReportStatus] | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
) -> NearbyOut:
    """Segnalazioni entro `radius_m` metri (da 250), dalla più recente. Posizioni arrotondate."""
    views = await deps.service.nearby(
        center=GeoPoint(lat=lat, lon=lon), radius_m=radius_m, statuses=status, limit=limit
    )
    visible = [v for v in views if is_visible_to(v.report, actor)]
    # Una sola lettura per tutti i profili dei segnalatori, non una per segnalazione.
    profiles = await deps.profiles.for_users({v.report.reporter_id for v in visible})
    return NearbyOut(items=[to_report_out(v, actor, profiles) for v in visible])


@router.get("/{report_id}", response_model=ReportOut, dependencies=[Depends(enforce_read_limit)])
async def get_report(report_id: ReportIdPath, actor: MaybeActor, deps: Deps) -> ReportOut:
    view = await deps.service.get(ReportId(report_id))
    if not is_visible_to(view.report, actor):
        # Respinta: per chi non è il Comune competente è come se non esistesse.
        raise NotFoundError("Segnalazione non trovata", code="report.not_found")
    return await _present(view, actor, deps)
