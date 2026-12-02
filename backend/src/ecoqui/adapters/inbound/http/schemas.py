"""Schemi Pydantic v2 dell'API: contratto HTTP separato dal dominio."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from ecoqui.domain.disposal.guide import DisposalDestination
from ecoqui.domain.reports.report import MAX_REASON, ReportStatus
from ecoqui.domain.reports.waste import Packaging, Volume, WasteCategory


class LocationOut(BaseModel):
    lat: float
    lon: float
    # False = posizione arrotondata (~100 m); True = esatta (solo Comune e assegnatario).
    precise: bool


class ClassificationOut(BaseModel):
    category: WasteCategory
    confidence: float
    volume: Volume
    packaging: Packaging
    labels: list[str]
    by_human: bool
    needs_human_review: bool
    model_version: str


class AdviceOut(BaseModel):
    destination: DisposalDestination
    citizen_can_handle: bool
    i18n_key: str
    safety_notes: list[str]


class ReportOut(BaseModel):
    id: str
    status: ReportStatus
    location: LocationOut
    description: str
    photo_urls: list[str]
    after_photo_url: str | None
    classification: ClassificationOut | None
    needs_human_review: bool
    is_hazardous: bool
    priority: int | None
    advice: AdviceOut | None
    confirmations: int
    submitted_at: datetime
    updated_at: datetime
    cleaned_at: datetime | None
    rejection_reason: str | None
    # Relativi a chi sta chiedendo (False se anonimo): non rivelano l'identità di nessuno.
    is_mine: bool
    confirmed_by_me: bool
    assigned_to_me: bool
    # Visibili solo a Comune/admin.
    reporter_id: str | None
    assignee_id: str | None


class NearbyOut(BaseModel):
    items: list[ReportOut]


class ClassificationIn(BaseModel):
    """Revisione umana della classificazione (solo Comune competente)."""

    model_config = ConfigDict(extra="forbid")

    category: WasteCategory
    volume: Volume
    packaging: Packaging


class RejectIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=1, max_length=MAX_REASON)
