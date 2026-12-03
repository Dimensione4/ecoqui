"""Repository PostGIS reale. Gira solo se ECOQUI_TEST_DATABASE_URL punta a un DB di prova
(in CI: servizio postgis/postgis). Lo schema si crea con la migrazione Alembic, così si prova
anche quella. ATTENZIONE: la tabella `reports` del DB indicato viene svuotata e poi eliminata."""

from __future__ import annotations

import asyncio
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
from sqlalchemy.exc import DBAPIError

from ecoqui.adapters.outbound.persistence.profiles import SqlProfileRepository
from ecoqui.adapters.outbound.persistence.repository import SqlReportRepository
from ecoqui.adapters.outbound.persistence.session import create_engine, create_session_factory
from ecoqui.application.ports import ConcurrencyError
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.profiles.profile import Avatar, PublicProfile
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
    yield config
    command.downgrade(config, "base")


@pytest.fixture
async def repo():
    assert DATABASE_URL
    engine = create_engine(DATABASE_URL)
    async with engine.begin() as connection:
        await connection.execute(text("TRUNCATE reports, profiles"))
    yield SqlReportRepository(create_session_factory(engine))
    await engine.dispose()


def new_report(
    report_id: str,
    where: GeoPoint = BARIANO,
    reporter: str = "u-1",
    *,
    at: datetime = NOW,
    municipality: str | None = "016018",
    accuracy_m: float | None = None,
) -> Report:
    return Report.submit(
        report_id=ReportId(report_id),
        reporter=Actor(reporter, Role.CITIZEN),
        location=where,
        photo_keys=("a" * 32 + ".webp", "b" * 32 + ".webp"),
        description="Sacchi dietro la scuola",
        municipality_code=municipality,
        now=at,
        accuracy_m=accuracy_m,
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


async def test_find_nearby_respects_radius(repo):
    offsets = {"near": 0.001, "mid": 0.01, "far": 0.1}  # gradi di latitudine: ~110 m, 1,1 km, 11 km
    for name, delta in offsets.items():
        await repo.add(new_report(name, GeoPoint(BARIANO.lat + delta, BARIANO.lon)))

    assert {r.id for r in await repo.find_nearby(BARIANO, 2_000)} == {"near", "mid"}
    assert {r.id for r in await repo.find_nearby(BARIANO, 20_000)} == {"near", "mid", "far"}
    assert await repo.find_nearby(BARIANO, 10) == []
    assert len(await repo.find_nearby(BARIANO, 20_000, limit=1)) == 1


async def test_find_nearby_orders_by_recency_never_by_distance(repo):
    # La più lontana è anche la più recente: se l'ordine fosse per distanza uscirebbe per ultima.
    await repo.add(new_report("old-near", GeoPoint(BARIANO.lat + 0.001, BARIANO.lon), at=NOW))
    await repo.add(
        new_report("mid", GeoPoint(BARIANO.lat + 0.005, BARIANO.lon), at=NOW + timedelta(hours=1))
    )
    await repo.add(
        new_report(
            "new-far", GeoPoint(BARIANO.lat + 0.01, BARIANO.lon), at=NOW + timedelta(hours=2)
        )
    )

    found = await repo.find_nearby(BARIANO, 5_000)

    assert [r.id for r in found] == ["new-far", "mid", "old-near"]


async def test_find_nearby_ties_on_date_are_broken_by_id_descending(repo):
    for name in ("a", "c", "b"):
        await repo.add(new_report(name))
    assert [r.id for r in await repo.find_nearby(BARIANO, 1_000)] == ["c", "b", "a"]


async def test_find_nearby_filters_on_the_public_rounded_location_only(repo):
    exact = GeoPoint(45.512644, 9.636644)  # ~0,5 m dal punto arrotondato a 5 decimali
    public = exact.coarsened()
    assert public != exact
    await repo.add(new_report("r-priv", exact))

    # Cercando esattamente sul punto pubblico, raggio 0,1 m: trovata (distanza 0 dal pubblico).
    assert [r.id for r in await repo.find_nearby(public, 0.1)] == ["r-priv"]
    # Cercando sul punto esatto con lo stesso raggio: NON trovata, perché il filtro usa la
    # colonna pubblica e non `location`.
    assert await repo.find_nearby(exact, 0.1) == []


async def test_public_location_column_is_stored_rounded_to_five_decimals(repo):
    await repo.add(new_report("r-pub", GeoPoint(45.5126449, 9.6366451)))
    async with repo._session_factory() as session:
        row = (
            await session.execute(
                text(
                    "SELECT ST_X(location_public::geometry), ST_Y(location_public::geometry),"
                    " ST_X(location::geometry), ST_Y(location::geometry)"
                    " FROM reports WHERE id = 'r-pub'"
                )
            )
        ).one()
    assert (row[0], row[1]) == (pytest.approx(9.63665), pytest.approx(45.51264))
    assert (row[2], row[3]) == (pytest.approx(9.6366451), pytest.approx(45.5126449))


async def test_accuracy_roundtrip_and_null_by_default(repo):
    await repo.add(new_report("r-acc", accuracy_m=12.3))
    await repo.add(new_report("r-noacc"))
    assert (await repo.get(ReportId("r-acc"))).accuracy_m == pytest.approx(12.3)
    assert (await repo.get(ReportId("r-noacc"))).accuracy_m is None


async def test_database_rejects_an_out_of_range_accuracy(repo):
    async with repo._session_factory() as session:
        with pytest.raises(DBAPIError):
            await session.execute(
                text(
                    "INSERT INTO reports (id, reporter_id, location, location_public, photo_keys,"
                    " status, submitted_at, updated_at, accuracy_m) VALUES ('bad', 'u',"
                    " 'SRID=4326;POINT(9 45)', 'SRID=4326;POINT(9 45)', '{k}', 'submitted',"
                    " now(), now(), 6000)"
                )
            )


async def test_municipality_code_roundtrip(repo):
    await repo.add(new_report("r-m", municipality="016018"))
    await repo.add(new_report("r-n", municipality=None))
    assert (await repo.get(ReportId("r-m"))).municipality_code == "016018"
    assert (await repo.get(ReportId("r-n"))).municipality_code is None


async def _insert_with_municipality(repo, code: str) -> None:
    async with repo._session_factory() as session, session.begin():
        await session.execute(
            text(
                "INSERT INTO reports (id, reporter_id, location, location_public, photo_keys,"
                " status, submitted_at, updated_at, municipality_code) VALUES ('bad', 'u',"
                " 'SRID=4326;POINT(9 45)', 'SRID=4326;POINT(9 45)', '{k}', 'submitted',"
                " now(), now(), :code)"
            ),
            {"code": code},
        )


async def test_database_rejects_a_malformed_municipality_code(repo):
    with pytest.raises(DBAPIError):
        await _insert_with_municipality(repo, "12")
    await _insert_with_municipality(repo, "016018")  # il formato corretto passa


async def test_find_nearby_filters_by_status(repo):
    await repo.add(new_report("a"))
    await repo.add(new_report("b"))
    b = await repo.get(ReportId("b"))
    assert b is not None
    b.reject(
        Actor("m-1", Role.MUNICIPALITY, "016018"),
        reason="Duplicato",
        now=NOW + timedelta(minutes=1),
    )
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


def test_migrations_backfill_location_public_and_keep_old_rows(migrated_schema):
    """Righe create con lo schema 0001 ricevono `location_public` a 5 decimali (0002 + 0003);
    il Comune e la precisione GPS restano NULL."""
    assert DATABASE_URL
    command.downgrade(migrated_schema, "0001")

    async def run(statement: str):
        engine = create_engine(DATABASE_URL)
        try:
            async with engine.begin() as connection:
                result = await connection.execute(text(statement))
                return result.all() if result.returns_rows else []
        finally:
            await engine.dispose()

    asyncio.run(run("TRUNCATE reports"))
    asyncio.run(
        run(
            "INSERT INTO reports (id, reporter_id, location, photo_keys, status, submitted_at,"
            " updated_at) VALUES ('old', 'u-1', 'SRID=4326;POINT(9.636642 45.512638)', '{k}',"
            " 'submitted', now(), now())"
        )
    )

    command.upgrade(migrated_schema, "head")

    row = asyncio.run(
        run(
            "SELECT ST_X(location_public::geometry), ST_Y(location_public::geometry),"
            " municipality_code, accuracy_m FROM reports WHERE id = 'old'"
        )
    )[0]
    assert (row[0], row[1]) == (pytest.approx(9.63664), pytest.approx(45.51264))
    assert row[2] is None
    assert row[3] is None


async def test_classification_summary_roundtrip_and_null_for_old_rows(repo):
    report = new_report("r-sum")
    report.attach_classification(
        Classification(
            category=WasteCategory.PLASTIC,
            confidence=0.9,
            volume=Volume.SMALL,
            packaging=Packaging.BAGGED,
            model_version="m#1",
            summary="Sacchi di plastica vicino al fosso",
        ),
        now=NOW,
    )
    await repo.add(report)
    await repo.add(new_report("r-none"))

    loaded = await repo.get(ReportId("r-sum"))
    assert loaded is not None and loaded.classification is not None
    assert loaded.classification.summary == "Sacchi di plastica vicino al fosso"
    untouched = await repo.get(ReportId("r-none"))
    assert untouched is not None and untouched.classification is None


async def test_profiles_upsert_and_batch_lookup(repo):
    profiles = SqlProfileRepository(repo._session_factory)
    assert await profiles.get_many([]) == {}
    assert await profiles.get_many(["u-1"]) == {}

    await profiles.save(PublicProfile("u-1", "Mario", Avatar.FOX), now=NOW)
    await profiles.save(PublicProfile("u-2", None, Avatar.OWL), now=NOW)
    await profiles.save(
        PublicProfile("u-1", "Mario R.", Avatar.TURTLE), now=NOW + timedelta(hours=1)
    )

    found = await profiles.get_many(["u-1", "u-2", "u-3"])

    assert found == {
        "u-1": PublicProfile("u-1", "Mario R.", Avatar.TURTLE),
        "u-2": PublicProfile("u-2", None, Avatar.OWL),
    }
