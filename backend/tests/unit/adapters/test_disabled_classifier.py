import asyncio

import pytest

from ecoqui.adapters.outbound.ai.disabled import ClassifierDisabledError, DisabledClassifier
from ecoqui.application.fakes import (
    FixedClock,
    FixedMunicipality,
    InMemoryPhotoStorage,
    InMemoryReportRepository,
    RecordingPublisher,
    SequentialIds,
    StaticEnvironment,
)
from ecoqui.application.use_cases.reports import ReportService
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.reports.actor import Actor, Role


def test_disabled_classifier_always_refuses():
    with pytest.raises(ClassifierDisabledError):
        asyncio.run(DisabledClassifier().classify([b"x"]))


def test_reports_still_work_and_go_to_human_review():
    service = ReportService(
        reports=InMemoryReportRepository(),
        photos=InMemoryPhotoStorage(),
        classifier=DisabledClassifier(),
        environment=StaticEnvironment(),
        events=RecordingPublisher(),
        clock=FixedClock(),
        ids=SequentialIds(),
        municipalities=FixedMunicipality(),
    )
    view = asyncio.run(
        service.submit(
            reporter=Actor("u-1", Role.CITIZEN),
            location=GeoPoint(45.5126, 9.6366),
            images=[b"jpeg"],
            description="",
        )
    )
    assert view.report.classification is None
    assert view.report.needs_human_review
