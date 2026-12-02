"""Repository PostGIS reale. Gira solo se ECOQUI_TEST_DATABASE_URL punta a un DB di prova
(in CI: servizio postgis/postgis). Lo schema si crea con la migrazione Alembic, così si prova
anche quella. ATTENZIONE: la tabella `reports` del DB indicato viene svuotata e poi eliminata."""

from __future__ import annotations

import os
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

pytest.importorskip("sqlalchemy")
pytest.importorskip("asyncpg")
pytest.importorskip("geoalchemy2")
pytest.importorskip("alembic")
pytest.importorskip("pytest_asyncio")

from alembic import command
from alembic.config import Config
from sqlalchemy import text

from ecoqui.adapters.outbound.persistence.repository import SqlReportRepository
from ecoqui.adapters.outbound.persistence.session import create_engine, create_session_factory
from ecoqui.application.ports import ConcurrencyError
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.reports.actor import Actor, Role
from ecoqui.domain.reports.report import Report, ReportId, ReportStatus
from ecoqui.domain.reports.waste import Classification, Packaging, Volume, WasteCategory

DATABASE_URL = os.environ.get("ECOQUI_TEST_DATABASE_URL")
BACKEND_DIR = Path(__file__).resolve().parents[2]

pytestmark = [
    pytest.mark.integration,
    pytest.mark.db,
    pytest.mark.skipif(not DATABASE_URL, reason="ECOQUI_TEST_DATABASE_URL non impostata"),
]

NOW = datetime(2026, 12, 2, 10, tzinfo=UTC)
BARIANO = GeoPoint(45.5126, 9.6366)


@pytest.fixture(scope="module", autouse=True)
def migrated_schema():
    """Applica la migrazione (sincrono: Alembic usa asyncio.run) e la toglie a fine test."""
    assert DATABASE_URL
    os.environ["ECOQUI_DATABASE_URL"] = DATABASE_URL
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    command.upgrade(config, "head")
    yield
    command.downgrade(config, "base")


@pytest.fixture
async def repo():
    assert DATABASE_URL
    engine = create_engine(DATABASE_URL)
    async with engine.begin() as connection:
        await connection.execute(text("TRUNCATE reports"))
    yield SqlReportRepository(create_session_factory(engine))
    await engine.dispose()


def new_report(report_id: str, where: GeoPoint = BARIANO, reporter: str = "u-1") -> Report:
    return Report.submit(
        report_id=ReportId(report_id),
        reporter=Actor(reporter, Role.CITIZEN),
        location=where,
        photo_keys=("a" * 32 + ".webp", "b" * 32 + ".webp"),
        description="Sacchi dietro la scuola",
        now=NOW,
    )


async def test_roundtrip_preserves_every_field(repo):
    report = new_report("r-1")
    report.attach_classification(
        Classification(
            category=WasteCategory.WEEE,
            confidence=0.83,
            volume=Volume.LARGE,
            packaging=Packaging.LOOSE,
            model_version="m#1",
            labels=("frigorifero", "lavatrice"),
        ),
        now=NOW,
    )
    comune = Actor("m-1", Role.MUNICIPALITY, "016018")
    report.confirm(comune, now=NOW + timedelta(minutes=1))  # verificata dal Comune
    report.take_charge(comune, now=NOW + timedelta(minutes=2))
    await repo.add(report)

    loaded = await repo.get(ReportId("r-1"))

    assert loaded is not None
    assert loaded.location.lat == pytest.approx(BARIANO.lat, abs=1e-9)
    assert loaded.location.lon == pytest.approx(BARIANO.lon, abs=1e-9)
    assert loaded.photo_keys == report.photo_keys
    assert loaded.description == "Sacchi dietro la scuola"
    assert loaded.status is ReportStatus.IN_PROGRESS
    assert loaded.reporter_id == "u-1"
    assert loaded.submitted_at == NOW
    assert loaded.updated_at == NOW + timedelta(minutes=2)
    assert loaded.classification == report.classification
    assert loaded.confirmed_by == frozenset({"m-1"})
    assert loaded.assignee == comune
    assert loaded.version == 0


async def test_unclassified_report_roundtrip(repo):
    await repo.add(new_report("r-2"))
    loaded = await repo.get(ReportId("r-2"))
    assert loaded is not None
    assert loaded.classification is None and loaded.assignee is None
    assert loaded.confirmed_by == frozenset()


async def test_get_unknown_returns_none(repo):
    assert await repo.get(ReportId("nope")) is None


async def test_save_persists_changes_and_bumps_version(repo):
    await repo.add(new_report("r-3"))
    report = await repo.get(ReportId("r-3"))
    assert report is not None
    report.confirm(Actor("u-2", Role.CITIZEN), now=NOW + timedelta(minutes=5))

    await repo.save(report)

    assert report.version == 1
    reloaded = await repo.get(ReportId("r-3"))
    assert reloaded is not None
    assert reloaded.version == 1
    assert reloaded.confirmed_by == frozenset({"u-2"})


async def test_stale_save_raises_concurrency_error_and_changes_nothing(repo):
    await repo.add(new_report("r-4"))
    first = await repo.get(ReportId("r-4"))
    second = await repo.get(ReportId("r-4"))
    assert first is not None and second is not None

    first.confirm(Actor("u-2", Role.CITIZEN), now=NOW + timedelta(minutes=1))
    await repo.save(first)
    second.confirm(Actor("u-3", Role.CITIZEN), now=NOW + timedelta(minutes=2))

    with pytest.raises(ConcurrencyError):
        await repo.save(second)
    assert second.version == 0  # non avanza se il salvataggio fallisce
    stored = await repo.get(ReportId("r-4"))
    assert stored is not None
    assert stored.confirmed_by == frozenset({"u-2"})


async def test_save_of_missing_report_raises_concurrency_error(repo):
    with pytest.raises(ConcurrencyError):
        await repo.save(new_report("fantasma"))


async def test_find_nearby_orders_by_distance_and_respects_radius(repo):
    offsets = {"near": 0.001, "mid": 0.01, "far": 0.1}  # gradi di latitudine: ~110 m, 1,1 km, 11 km
    for name, delta in offsets.items():
        await repo.add(new_report(name, GeoPoint(BARIANO.lat + delta, BARIANO.lon)))

    within_2km = await repo.find_nearby(BARIANO, 2_000)
    assert [r.id for r in within_2km] == ["near", "mid"]

    within_20km = await repo.find_nearby(BARIANO, 20_000)
    assert [r.id for r in within_20km] == ["near", "mid", "far"]

    assert await repo.find_nearby(BARIANO, 10) == []
    assert [r.id for r in await repo.find_nearby(BARIANO, 20_000, limit=1)] == ["near"]


async def test_find_nearby_filters_by_status(repo):
    await repo.add(new_report("a"))
    await repo.add(new_report("b"))
    b = await repo.get(ReportId("b"))
    assert b is not None
    b.reject(Actor("m-1", Role.MUNICIPALITY), reason="Duplicato", now=NOW + timedelta(minutes=1))
    await repo.save(b)

    rejected = await repo.find_nearby(BARIANO, 1_000, statuses=[ReportStatus.REJECTED])
    assert [r.id for r in rejected] == ["b"]
    assert rejected[0].rejection_reason == "Duplicato"
    open_ones = await repo.find_nearby(
        BARIANO, 1_000, statuses=[ReportStatus.SUBMITTED, ReportStatus.VERIFIED]
    )
    assert [r.id for r in open_ones] == ["a"]
    assert len(await repo.find_nearby(BARIANO, 1_000)) == 2


async def test_input_is_never_interpolated_into_sql(repo):
    nasty = "r-1'; DROP TABLE reports; --"
    await repo.add(new_report(nasty))
    assert (await repo.get(ReportId(nasty))) is not None
    assert len(await repo.find_nearby(BARIANO, 1_000)) == 1
