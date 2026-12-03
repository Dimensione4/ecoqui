"""Schemi Pydantic v2 dell'API: contratto HTTP separato dal dominio."""

from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from ecoqui.domain.disposal.guide import DisposalDestination
from ecoqui.domain.profiles.profile import Avatar
from ecoqui.domain.reports.report import MAX_REASON, ReportStatus
from ecoqui.domain.reports.waste import MAX_SUMMARY, Packaging, Volume, WasteCategory


class LocationOut(BaseModel):
    lat: float
    lon: float
    # False = posizione pubblica arrotondata a 5 decimali (~1 m); True = esatta, non arrotondata.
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
    summary: str | None


class AdviceOut(BaseModel):
    destination: DisposalDestination
    citizen_can_handle: bool
    i18n_key: str
    safety_notes: list[str]


class ReporterOut(BaseModel):
    """La "firma" di chi ha segnalato: solo nome scelto e avatar, mai l'identità dell'account."""

    display_name: str  # il nome scelto, oppure "Un cittadino"
    avatar: Avatar


class ProfileIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    display_name: str | None = None
    avatar: Avatar = Avatar.SEEDLING


class ProfileOut(BaseModel):
    display_name: str | None
    avatar: Avatar


class ReportOut(BaseModel):
    id: str
    status: ReportStatus
    reporter: ReporterOut
    location: LocationOut
    # Precisione del GPS in metri, se il dispositivo l'ha comunicata.
    accuracy_m: float | None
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
    # Facoltativa: se manca resta la sintesi dell'AI.
    summary: str | None = Field(default=None, max_length=MAX_SUMMARY)


class RejectIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=1, max_length=MAX_REASON)


class MunicipalityOut(BaseModel):
    code: str  # codice ISTAT, 6 cifre
    name: str


class CentreLocationOut(BaseModel):
    lat: float
    lon: float


class OpeningIntervalOut(BaseModel):
    weekday: int  # ISO: lunedì = 1 ... domenica = 7
    opens: str  # "HH:MM", ora di Roma
    closes: str


class CentreSourceOut(BaseModel):
    name: str
    url: str | None


class CollectionCentreOut(BaseModel):
    id: str
    name: str
    municipality_name: str | None
    address: str | None
    location: CentreLocationOut
    distance_m: int
    opening_hours: list[OpeningIntervalOut]
    opening_hours_raw: str | None
    open_now: bool
    source: CentreSourceOut
    verified_on: date | None


class CollectionCentresOut(BaseModel):
    municipality: MunicipalityOut | None
    centres: list[CollectionCentreOut]
