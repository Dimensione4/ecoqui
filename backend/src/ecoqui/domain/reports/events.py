from dataclasses import dataclass

from ecoqui.domain.reports.waste import WasteCategory
from ecoqui.domain.shared.events import DomainEvent


@dataclass(frozen=True, slots=True, kw_only=True)
class ReportSubmitted(DomainEvent):
    report_id: str
    reporter_id: str


@dataclass(frozen=True, slots=True, kw_only=True)
class ReportClassified(DomainEvent):
    report_id: str
    category: WasteCategory
    needs_human_review: bool


@dataclass(frozen=True, slots=True, kw_only=True)
class ReportConfirmed(DomainEvent):
    report_id: str
    by_user_id: str


@dataclass(frozen=True, slots=True, kw_only=True)
class ReportVerified(DomainEvent):
    report_id: str


@dataclass(frozen=True, slots=True, kw_only=True)
class ReportTakenInCharge(DomainEvent):
    report_id: str
    assignee_id: str


@dataclass(frozen=True, slots=True, kw_only=True)
class ReportCleaned(DomainEvent):
    report_id: str
    cleaned_by_id: str


@dataclass(frozen=True, slots=True, kw_only=True)
class ReportClosed(DomainEvent):
    report_id: str


@dataclass(frozen=True, slots=True, kw_only=True)
class ReportRejected(DomainEvent):
    report_id: str
    reason: str


@dataclass(frozen=True, slots=True, kw_only=True)
class ReportReleased(DomainEvent):
    report_id: str
    previous_assignee_id: str
