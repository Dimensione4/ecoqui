"""Ciclo di vita di una segnalazione (Report).

segnalata -> verificata -> presa in carico -> ripulita -> chiusa
                \\-> respinta / duplicata
"""

from datetime import UTC, datetime, timedelta

import pytest

from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.reports.actor import Actor, Role
from ecoqui.domain.reports.events import (
    ReportCleaned,
    ReportSubmitted,
    ReportVerified,
)
from ecoqui.domain.reports.report import (
    COMMUNITY_CONFIRMATIONS_TO_VERIFY,
    Report,
    ReportId,
    ReportStatus,
)
from ecoqui.domain.reports.waste import Classification, Packaging, Volume, WasteCategory
from ecoqui.domain.shared.errors import DomainRuleViolation, DomainValidationError

NOW = datetime(2026, 12, 2, 10, 0, tzinfo=UTC)
WHERE = GeoPoint(45.5126, 9.6366)

alice = Actor(user_id="u-alice", role=Role.CITIZEN)
bob = Actor(user_id="u-bob", role=Role.CITIZEN)
carla = Actor(user_id="u-carla", role=Role.CITIZEN)
dario = Actor(user_id="u-dario", role=Role.CITIZEN)
operator = Actor(user_id="u-comune", role=Role.MUNICIPALITY, municipality_code="016018")


def _submit(**overrides) -> Report:
    data = {
        "report_id": ReportId("r-1"),
        "reporter": alice,
        "location": WHERE,
        "photo_keys": ("photos/r-1/a.webp",),
        "description": "Sacchi abbandonati vicino al fosso",
        "municipality_code": "016018",
        "now": NOW,
    }
    data.update(overrides)
    return Report.submit(**data)


def _classification(category=WasteCategory.PLASTIC, confidence=0.92, volume=Volume.SMALL):
    return Classification(
        category=category,
        confidence=confidence,
        volume=volume,
        packaging=Packaging.BAGGED,
        model_version="test-1",
    )


class TestSubmit:
    def test_a_new_report_is_submitted_and_emits_an_event(self):
        report = _submit()
        assert report.status is ReportStatus.SUBMITTED
        events = report.pull_events()
        assert [type(e) for e in events] == [ReportSubmitted]
        assert report.pull_events() == []  # gli eventi si consumano una volta sola

    def test_a_report_needs_at_least_one_photo(self):
        with pytest.raises(DomainValidationError):
            _submit(photo_keys=())

    def test_too_many_photos_are_rejected(self):
        with pytest.raises(DomainValidationError):
            _submit(photo_keys=tuple(f"p{i}.webp" for i in range(6)))

    def test_description_is_trimmed_and_limited(self):
        assert _submit(description="  ciao  ").description == "ciao"
        with pytest.raises(DomainValidationError):
            _submit(description="x" * 1001)


class TestClassification:
    def test_confident_classification_is_attached(self):
        report = _submit()
        report.attach_classification(_classification(), now=NOW)
        assert report.classification is not None
        assert report.needs_human_review is False

    def test_low_confidence_requires_human_review(self):
        report = _submit()
        report.attach_classification(_classification(confidence=0.4), now=NOW)
        assert report.needs_human_review is True

    def test_confidence_must_be_between_0_and_1(self):
        with pytest.raises(DomainValidationError):
            _classification(confidence=1.2)


class TestVerification:
    def test_reporter_cannot_confirm_own_report(self):
        report = _submit()
        with pytest.raises(DomainRuleViolation):
            report.confirm(alice, now=NOW)

    def test_same_citizen_confirms_only_once(self):
        report = _submit()
        report.confirm(bob, now=NOW)
        with pytest.raises(DomainRuleViolation):
            report.confirm(bob, now=NOW)

    def test_enough_community_confirmations_verify_the_report(self):
        assert COMMUNITY_CONFIRMATIONS_TO_VERIFY == 3
        report = _submit()
        report.pull_events()
        for citizen in (bob, carla, dario):
            report.confirm(citizen, now=NOW)
        assert report.status is ReportStatus.VERIFIED
        assert any(isinstance(e, ReportVerified) for e in report.pull_events())

    def test_municipality_verifies_immediately(self):
        report = _submit()
        report.confirm(operator, now=NOW)
        assert report.status is ReportStatus.VERIFIED


class TestCleanup:
    def _verified(self, category=WasteCategory.PLASTIC) -> Report:
        report = _submit()
        report.attach_classification(_classification(category=category), now=NOW)
        report.confirm(operator, now=NOW)
        return report

    def test_cannot_take_charge_of_unverified_report(self):
        with pytest.raises(DomainRuleViolation):
            _submit().take_charge(bob, now=NOW)

    def test_volunteer_takes_charge_of_safe_waste(self):
        report = self._verified()
        report.take_charge(bob, now=NOW)
        assert report.status is ReportStatus.IN_PROGRESS
        assert report.assignee == bob

    def test_citizens_cannot_take_charge_of_hazardous_waste(self):
        report = self._verified(category=WasteCategory.HAZARDOUS)
        with pytest.raises(DomainRuleViolation):
            report.take_charge(bob, now=NOW)
        report.take_charge(operator, now=NOW)
        assert report.status is ReportStatus.IN_PROGRESS

    def test_cleaning_requires_an_after_photo_and_the_assignee(self):
        report = self._verified()
        report.take_charge(bob, now=NOW)
        with pytest.raises(DomainRuleViolation):
            report.mark_cleaned(carla, after_photo_key="after.webp", now=NOW)
        with pytest.raises(DomainValidationError):
            report.mark_cleaned(bob, after_photo_key="", now=NOW)

        later = NOW + timedelta(hours=2)
        report.mark_cleaned(bob, after_photo_key="after.webp", now=later)
        assert report.status is ReportStatus.CLEANED
        assert report.cleaned_at == later
        assert any(isinstance(e, ReportCleaned) for e in report.pull_events())

    def test_only_municipality_closes_a_cleaned_report(self):
        report = self._verified()
        report.take_charge(bob, now=NOW)
        report.mark_cleaned(bob, after_photo_key="after.webp", now=NOW)
        with pytest.raises(DomainRuleViolation):
            report.close(bob, now=NOW)
        report.close(operator, now=NOW)
        assert report.status is ReportStatus.CLOSED


class TestRejection:
    def test_municipality_can_reject_with_reason(self):
        report = _submit()
        report.reject(operator, reason="Area privata già gestita", now=NOW)
        assert report.status is ReportStatus.REJECTED

    def test_citizen_cannot_reject(self):
        with pytest.raises(DomainRuleViolation):
            _submit().reject(bob, reason="no", now=NOW)

    def test_closed_report_cannot_be_rejected(self):
        report = _submit()
        report.reject(operator, reason="dup", now=NOW)
        with pytest.raises(DomainRuleViolation):
            report.reject(operator, reason="ancora", now=NOW)


def test_submit_keeps_the_gps_accuracy_rounded_to_a_tenth():
    assert _submit(accuracy_m=4.26).accuracy_m == 4.3
    assert _submit().accuracy_m is None


@pytest.mark.parametrize("accuracy", [0, -5, 5000.5, float("nan")])
def test_submit_rejects_invalid_gps_accuracy(accuracy):
    with pytest.raises(DomainValidationError) as error:
        _submit(accuracy_m=accuracy)
    assert error.value.code == "geo.accuracy"
