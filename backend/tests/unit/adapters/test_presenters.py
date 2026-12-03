"""Regole di riservatezza dell'API, verificabili senza FastAPI."""

from datetime import UTC, datetime

import pytest

from ecoqui.adapters.inbound.http.presenters import (
    can_see_exact_location,
    is_visible_to,
    to_report_out,
)
from ecoqui.application.use_cases.reports import ReportView
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.reports.actor import Actor, Role
from ecoqui.domain.reports.report import Report, ReportId, ReportStatus

NOW = datetime(2026, 12, 2, 10, tzinfo=UTC)
EXACT = GeoPoint(45.512641, 9.636644)  # 6 decimali: l'arrotondamento pubblico è osservabile

reporter = Actor("u-1", Role.CITIZEN)
citizen = Actor("u-2", Role.CITIZEN)
assignee = Actor("u-5", Role.CITIZEN)
comune = Actor("m-1", Role.MUNICIPALITY, "016018")
other_comune = Actor("m-2", Role.MUNICIPALITY, "016999")
admin = Actor("a-1", Role.ADMIN)


def make_report(
    status=ReportStatus.SUBMITTED, municipality="016018", assigned=None, accuracy_m=None
) -> Report:
    report = Report.submit(
        report_id=ReportId("r-1"),
        reporter=reporter,
        location=EXACT,
        accuracy_m=accuracy_m,
        photo_keys=("k.webp",),
        description="Sacchi",
        municipality_code=municipality,
        now=NOW,
    )
    report.status = status
    report.assignee = assigned
    return report


def render(report, actor):
    return to_report_out(ReportView(report=report, priority=None, advice=None), actor)


@pytest.mark.parametrize(
    ("actor", "precise"),
    [
        (None, False),
        (reporter, False),
        (citizen, False),
        (other_comune, False),
        (comune, True),
        (admin, True),
    ],
)
def test_exact_location_only_for_the_governing_authority(actor, precise):
    out = render(make_report(), actor)
    assert out.location.precise is precise
    expected = EXACT if precise else EXACT.coarsened()
    assert (out.location.lat, out.location.lon) == (expected.lat, expected.lon)


def test_public_location_is_rounded_to_five_decimals_about_one_metre():
    out = render(make_report(), None)
    assert (out.location.lat, out.location.lon) == (45.51264, 9.63664)
    assert EXACT.distance_m(GeoPoint(out.location.lat, out.location.lon)) < 1.0


@pytest.mark.parametrize("actor", [None, citizen, comune])
def test_gps_accuracy_is_exposed_to_everyone(actor):
    assert render(make_report(accuracy_m=7.46), actor).accuracy_m == 7.5
    assert render(make_report(), actor).accuracy_m is None


@pytest.mark.parametrize(
    ("status", "sees"),
    [
        (ReportStatus.SUBMITTED, False),
        (ReportStatus.VERIFIED, False),
        (ReportStatus.IN_PROGRESS, True),  # solo finché è in corso
        (ReportStatus.CLEANED, False),
        (ReportStatus.CLOSED, False),
    ],
)
def test_assignee_sees_exact_location_only_while_in_progress(status, sees):
    report = make_report(status, assigned=assignee)
    assert can_see_exact_location(report, assignee) is sees
    assert can_see_exact_location(report, citizen) is False


def test_reporter_and_assignee_ids_are_for_the_governing_authority_only():
    report = make_report(ReportStatus.IN_PROGRESS, assigned=assignee)

    for actor in (None, citizen, reporter, assignee, other_comune):
        out = render(report, actor)
        assert out.reporter_id is None
        assert out.assignee_id is None

    for actor in (comune, admin):
        out = render(report, actor)
        assert out.reporter_id == "u-1"
        assert out.assignee_id == "u-5"


def test_relative_flags_never_reveal_other_people():
    report = make_report(ReportStatus.IN_PROGRESS, assigned=assignee)
    report.confirmed_by = frozenset({"u-2", "u-3"})

    seen_by_citizen = render(report, citizen)
    assert (seen_by_citizen.is_mine, seen_by_citizen.confirmed_by_me) == (False, True)
    assert seen_by_citizen.confirmations == 2
    assert render(report, reporter).is_mine is True
    assert render(report, assignee).assigned_to_me is True
    assert render(report, None).confirmed_by_me is False
    assert "u-3" not in render(report, citizen).model_dump_json()


def test_operator_of_a_report_without_municipality_governs_nothing():
    report = make_report(municipality=None)
    assert render(report, comune).location.precise is False
    assert render(report, admin).location.precise is True


@pytest.mark.parametrize(
    ("actor", "visible"),
    [
        (None, False),
        (reporter, False),
        (citizen, False),
        (other_comune, False),
        (comune, True),
        (admin, True),
    ],
)
def test_rejected_reports_are_visible_only_to_the_governing_authority(actor, visible):
    assert is_visible_to(make_report(ReportStatus.REJECTED), actor) is visible


def test_non_rejected_reports_are_visible_to_everyone():
    for status in set(ReportStatus) - {ReportStatus.REJECTED}:
        assert is_visible_to(make_report(status), None) is True
