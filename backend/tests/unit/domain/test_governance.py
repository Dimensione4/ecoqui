"""Regole emerse dalla revisione di sicurezza del 2026-12-02.

- Ogni Comune governa solo le proprie segnalazioni.
- Un cittadino prende in carico solo ciò che è classificato, rivisto e gestibile senza rischi.
- Un incarico si può rilasciare; la classificazione si può correggere da una persona.
"""

from datetime import UTC, datetime

import pytest

from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.reports.actor import Actor, Role
from ecoqui.domain.reports.report import Report, ReportId, ReportStatus
from ecoqui.domain.reports.waste import Classification, Packaging, Volume, WasteCategory
from ecoqui.domain.shared.errors import DomainRuleViolation, DomainValidationError

NOW = datetime(2026, 12, 2, 10, tzinfo=UTC)
BARIANO = "016018"
ROMANO = "016183"

alice = Actor("u-alice", Role.CITIZEN)
bob = Actor("u-bob", Role.CITIZEN)
comune = Actor("u-comune", Role.MUNICIPALITY, BARIANO)
altro_comune = Actor("u-romano", Role.MUNICIPALITY, ROMANO)
admin = Actor("u-admin", Role.ADMIN)


def _report(municipality: str | None = BARIANO) -> Report:
    return Report.submit(
        report_id=ReportId("r-1"),
        reporter=alice,
        location=GeoPoint(45.5126, 9.6366),
        photo_keys=("a.webp",),
        description="",
        municipality_code=municipality,
        now=NOW,
    )


def _classified(
    category=WasteCategory.PLASTIC, volume=Volume.SMALL, confidence=0.9, *, human=False
):
    report = _report()
    report.attach_classification(
        Classification(
            category=category,
            confidence=confidence,
            volume=volume,
            packaging=Packaging.BAGGED,
            model_version="t",
            by_human=human,
        ),
        now=NOW,
    )
    report.confirm(comune, now=NOW)
    return report


class TestMunicipalityBoundaries:
    def test_operator_of_another_municipality_cannot_act(self):
        report = _report()
        with pytest.raises(DomainRuleViolation):
            report.confirm(altro_comune, now=NOW)
        with pytest.raises(DomainRuleViolation):
            report.reject(altro_comune, reason="non mio", now=NOW)

    def test_operator_of_the_right_municipality_governs(self):
        report = _report()
        report.reject(comune, reason="area privata", now=NOW)
        assert report.status is ReportStatus.REJECTED

    def test_admin_governs_everywhere(self):
        report = _report()
        report.confirm(admin, now=NOW)
        assert report.status is ReportStatus.VERIFIED

    def test_report_outside_any_known_municipality_is_only_for_admin(self):
        report = _report(municipality=None)
        with pytest.raises(DomainRuleViolation):
            report.confirm(comune, now=NOW)
        report.confirm(admin, now=NOW)

    def test_municipality_code_must_be_an_istat_code(self):
        with pytest.raises(DomainValidationError):
            _report(municipality="Bariano")

    def test_operator_without_municipality_governs_nothing(self):
        assert not Actor("x", Role.MUNICIPALITY).governs(BARIANO)


class TestCitizenTakeCharge:
    def test_unclassified_report_cannot_be_taken_by_citizens(self):
        report = _report()
        report.confirm(comune, now=NOW)
        with pytest.raises(DomainRuleViolation):
            report.take_charge(bob, now=NOW)

    def test_low_confidence_report_cannot_be_taken_by_citizens(self):
        with pytest.raises(DomainRuleViolation):
            _classified(confidence=0.3).take_charge(bob, now=NOW)

    @pytest.mark.parametrize(
        ("category", "volume"),
        [
            (WasteCategory.UNKNOWN, Volume.SMALL),
            (WasteCategory.HAZARDOUS, Volume.SMALL),
            (WasteCategory.BULKY, Volume.LARGE),
            (WasteCategory.MIXED, Volume.VERY_LARGE),
        ],
    )
    def test_citizens_only_take_what_they_can_safely_handle(self, category, volume):
        report = _classified(category, volume, human=True)
        with pytest.raises(DomainRuleViolation):
            report.take_charge(bob, now=NOW)
        report.take_charge(comune, now=NOW)  # il Comune sì
        assert report.status is ReportStatus.IN_PROGRESS

    def test_safe_small_waste_can_be_taken_by_a_volunteer(self):
        report = _classified()
        report.take_charge(bob, now=NOW)
        assert report.assignee == bob


class TestRelease:
    def test_assignee_can_release(self):
        report = _classified()
        report.take_charge(bob, now=NOW)
        report.release(bob, now=NOW)
        assert report.status is ReportStatus.VERIFIED
        assert report.assignee is None

    def test_municipality_can_release_someone_elses_assignment(self):
        report = _classified()
        report.take_charge(bob, now=NOW)
        report.release(comune, now=NOW)
        assert report.assignee is None

    def test_others_cannot_release(self):
        report = _classified()
        report.take_charge(bob, now=NOW)
        with pytest.raises(DomainRuleViolation):
            report.release(alice, now=NOW)
        with pytest.raises(DomainRuleViolation):
            report.release(altro_comune, now=NOW)


class TestHumanReview:
    def test_municipality_reviews_the_classification(self):
        report = _classified(confidence=0.3)
        assert report.needs_human_review
        report.review_classification(
            comune,
            category=WasteCategory.GLASS,
            volume=Volume.SMALL,
            packaging=Packaging.BAGGED,
            now=NOW,
        )
        assert report.classification is not None
        assert report.classification.by_human
        assert report.classification.category is WasteCategory.GLASS
        assert not report.needs_human_review

    def test_citizens_cannot_review(self):
        with pytest.raises(DomainRuleViolation):
            _classified().review_classification(
                bob,
                category=WasteCategory.GLASS,
                volume=Volume.SMALL,
                packaging=Packaging.BAGGED,
                now=NOW,
            )


class TestCleanedPermission:
    def test_permission_is_checkable_before_uploading_the_photo(self):
        report = _classified()
        report.take_charge(bob, now=NOW)
        with pytest.raises(DomainRuleViolation):
            report.ensure_can_mark_cleaned(alice)
        report.ensure_can_mark_cleaned(bob)
        report.ensure_can_mark_cleaned(comune)
