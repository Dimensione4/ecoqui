import asyncio

import pytest

from ecoqui.application.fakes import (
    FixedClock,
    FixedMunicipality,
    InMemoryPhotoStorage,
    InMemoryReportRepository,
    RecordingPublisher,
    SequentialIds,
    StaticEnvironment,
    StubClassifier,
)
from ecoqui.application.ports import ConcurrencyError
from ecoqui.application.use_cases.reports import ReportService
from ecoqui.domain.disposal.guide import DisposalDestination
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.reports.actor import Actor, Role
from ecoqui.domain.reports.events import ReportCleaned, ReportSubmitted
from ecoqui.domain.reports.report import ReportId, ReportStatus
from ecoqui.domain.reports.waste import Packaging, Volume, WasteCategory
from ecoqui.domain.shared.errors import DomainRuleViolation, DomainValidationError, NotFoundError

BARIANO = GeoPoint(45.5126, 9.6366)
alice = Actor("u-alice", Role.CITIZEN)
bob = Actor("u-bob", Role.CITIZEN)
comune = Actor("u-comune", Role.MUNICIPALITY, "016018")


def run(coro):
    return asyncio.run(coro)


def _service(**overrides) -> ReportService:
    deps = {
        "reports": InMemoryReportRepository(),
        "photos": InMemoryPhotoStorage(),
        "classifier": StubClassifier(),
        "environment": StaticEnvironment(),
        "events": RecordingPublisher(),
        "clock": FixedClock(),
        "ids": SequentialIds(),
        "municipalities": FixedMunicipality(),
    }
    deps.update(overrides)
    return ReportService(**deps)


def _submit(service: ReportService):
    return run(
        service.submit(reporter=alice, location=BARIANO, images=[b"jpeg"], description="sacchi")
    )


def test_submit_stores_photos_classifies_and_publishes():
    publisher = RecordingPublisher()
    service = _service(events=publisher)
    view = _submit(service)

    assert view.report.status is ReportStatus.SUBMITTED
    assert view.report.photo_keys == ("photos/u-alice/1.webp",)
    assert view.advice is not None
    assert view.advice.destination is DisposalDestination.DOOR_TO_DOOR
    assert view.priority is not None
    assert any(isinstance(e, ReportSubmitted) for e in publisher.published)


def test_submit_still_works_when_ai_is_down():
    view = _submit(_service(classifier=StubClassifier(fail=True)))
    assert view.report.classification is None
    assert view.report.needs_human_review is True
    assert view.advice is None


def test_submit_without_images_is_rejected():
    service = _service()
    with pytest.raises(DomainValidationError):
        run(service.submit(reporter=alice, location=BARIANO, images=[], description=""))


def test_full_lifecycle_through_the_service():
    publisher = RecordingPublisher()
    service = _service(events=publisher)
    report_id = _submit(service).report.id

    run(service.confirm(report_id=report_id, actor=comune))
    run(service.take_charge(report_id=report_id, actor=bob))
    run(service.mark_cleaned(report_id=report_id, actor=bob, after_image=b"after"))
    view = run(service.close(report_id=report_id, actor=comune))

    assert view.report.status is ReportStatus.CLOSED
    assert any(isinstance(e, ReportCleaned) for e in publisher.published)


def test_unknown_report_raises_not_found():
    with pytest.raises(NotFoundError):
        run(_service().get(ReportId("nope")))


def test_proximity_to_water_raises_priority():
    near = _submit(_service(environment=StaticEnvironment(water_m=10))).priority
    far = _submit(_service()).priority
    assert near is not None
    assert far is not None
    assert near > far


def test_nearby_validates_radius_and_filters_by_distance():
    service = _service()
    _submit(service)
    assert len(run(service.nearby(center=BARIANO, radius_m=500))) == 1
    assert run(service.nearby(center=GeoPoint(45.7, 9.7), radius_m=500)) == []
    with pytest.raises(DomainValidationError):
        run(service.nearby(center=BARIANO, radius_m=100))  # sotto il minimo anti-trilaterazione
    with pytest.raises(DomainValidationError):
        run(service.nearby(center=BARIANO, radius_m=1_000_000))


def test_concurrent_updates_are_detected():
    repo = InMemoryReportRepository()
    service = _service(reports=repo)
    report_id = _submit(service).report.id

    stale = run(repo.get(report_id))
    run(service.confirm(report_id=report_id, actor=comune))
    assert stale is not None
    with pytest.raises(ConcurrencyError):
        run(repo.save(stale))


def test_classifier_receives_only_cleaned_photos():
    classifier = StubClassifier()
    _submit(_service(classifier=classifier))
    assert classifier.received == [b"clean:jpeg"]


def test_report_gets_the_municipality_of_its_location():
    view = _submit(_service(municipalities=FixedMunicipality("016018")))
    assert view.report.municipality_code == "016018"


def test_invalid_photo_leaves_no_orphan_files():
    photos = InMemoryPhotoStorage(invalid_payload=b"not-an-image")
    service = _service(photos=photos)
    with pytest.raises(DomainValidationError):
        run(
            service.submit(
                reporter=alice,
                location=BARIANO,
                images=[b"ok-1", b"ok-2", b"not-an-image"],
                description="",
            )
        )
    assert photos.blobs == {}


def test_unauthorized_cleaned_upload_never_touches_storage():
    photos = InMemoryPhotoStorage()
    service = _service(photos=photos)
    report_id = _submit(service).report.id
    run(service.confirm(report_id=report_id, actor=comune))
    run(service.take_charge(report_id=report_id, actor=bob))
    before = dict(photos.blobs)
    with pytest.raises(DomainRuleViolation):
        run(service.mark_cleaned(report_id=report_id, actor=alice, after_image=b"x"))
    assert photos.blobs == before


def test_nearby_filters_on_the_public_position_and_orders_by_recency():
    """Il filtro usa la posizione pubblica (5 decimali), non quella con tutte le cifre."""
    service = _service()
    near = GeoPoint(45.512344, 9.63634)  # il pubblico (45.51234) è ~0,4 m più a sud
    run(service.submit(reporter=alice, location=near, images=[b"a"], description=""))
    public = near.coarsened()
    assert public != near
    center = GeoPoint(public.lat - 0.003, public.lon)  # ~334 m a sud: il pubblico è più vicino
    radius = public.distance_m(center)
    assert near.distance_m(center) > radius
    assert len(run(service.nearby(center=center, radius_m=radius))) == 1
    assert run(service.nearby(center=GeoPoint(public.lat + 0.01, public.lon), radius_m=250)) == []


def test_submit_passes_gps_accuracy_to_the_report():
    service = _service()
    view = run(
        service.submit(
            reporter=alice,
            location=BARIANO,
            images=[b"jpeg"],
            description="",
            accuracy_m=12.34,
        )
    )
    assert view.report.accuracy_m == 12.3
    assert _submit(service).report.accuracy_m is None


def test_submit_rejects_invalid_accuracy_without_leaving_photos():
    photos = InMemoryPhotoStorage()
    service = _service(photos=photos)
    with pytest.raises(DomainValidationError):
        run(
            service.submit(
                reporter=alice,
                location=BARIANO,
                images=[b"jpeg"],
                description="",
                accuracy_m=-3,
            )
        )
    assert photos.blobs == {}


def test_release_and_human_review_through_the_service():
    service = _service(classifier=StubClassifier(fail=True))  # niente AI
    report_id = _submit(service).report.id
    run(service.confirm(report_id=report_id, actor=comune))
    with pytest.raises(DomainRuleViolation):
        run(service.take_charge(report_id=report_id, actor=bob))  # non classificata
    run(
        service.review_classification(
            report_id=report_id,
            actor=comune,
            category=WasteCategory.PLASTIC,
            volume=Volume.SMALL,
            packaging=Packaging.BAGGED,
        )
    )
    run(service.take_charge(report_id=report_id, actor=bob))
    view = run(service.release(report_id=report_id, actor=bob))
    assert view.report.status is ReportStatus.VERIFIED
