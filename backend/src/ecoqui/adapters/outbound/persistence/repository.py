"""Repository delle segnalazioni su PostgreSQL/PostGIS."""

from __future__ import annotations

from collections.abc import Sequence

from geoalchemy2 import Geography
from sqlalchemy import cast, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from ecoqui.adapters.outbound.persistence.mappers import (
    SRID,
    to_domain,
    to_row,
    to_updatable_values,
)
from ecoqui.adapters.outbound.persistence.models import ReportRow
from ecoqui.application.ports import ConcurrencyError
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.reports.report import Report, ReportId, ReportStatus

_GEOGRAPHY_POINT = Geography(geometry_type="POINT", srid=SRID)


class SqlReportRepository:
    """Implementa la porta `ReportRepository`. Una transazione per operazione.

    Tutte le query sono parametrizzate (nessuna stringa SQL costruita a mano).
    """

    def __init__(self, session_factory: async_sessionmaker[AsyncSession]) -> None:
        self._session_factory = session_factory

    async def get(self, report_id: ReportId) -> Report | None:
        async with self._session_factory() as session:
            row = await session.get(ReportRow, report_id)
            return to_domain(row) if row is not None else None

    async def add(self, report: Report) -> None:
        async with self._session_factory() as session, session.begin():
            session.add(to_row(report))

    async def save(self, report: Report) -> None:
        """UPDATE ... WHERE version = :letta; zero righe = qualcuno ha scritto prima di noi."""
        statement = (
            update(ReportRow)
            .where(ReportRow.id == report.id, ReportRow.version == report.version)
            .values(**to_updatable_values(report), version=report.version + 1)
            .returning(ReportRow.id)
            .execution_options(synchronize_session=False)
        )
        async with self._session_factory() as session, session.begin():
            updated = (await session.execute(statement)).scalar_one_or_none()
            if updated is None:
                raise ConcurrencyError(report.id)
        report.version += 1

    async def find_nearby(
        self,
        center: GeoPoint,
        radius_m: float,
        *,
        statuses: Sequence[ReportStatus] | None = None,
        limit: int = 100,
    ) -> list[Report]:
        origin = cast(
            func.ST_SetSRID(func.ST_MakePoint(center.lon, center.lat), SRID), _GEOGRAPHY_POINT
        )
        statement = (
            select(ReportRow)
            # Privacy: si filtra sulla posizione PUBBLICA (arrotondata) e si ordina per data.
            # Con posizione esatta o ordine per distanza, chi interroga da più punti
            # ricaverebbe per trilaterazione dove abita chi ha segnalato.
            # ST_DWithin su geography usa l'indice GIST; il raggio è in metri.
            .where(func.ST_DWithin(ReportRow.location_public, origin, radius_m))
            .order_by(ReportRow.submitted_at.desc(), ReportRow.id.desc())
            .limit(limit)
        )
        if statuses is not None:
            statement = statement.where(ReportRow.status.in_([s.value for s in statuses]))
        async with self._session_factory() as session:
            rows = (await session.execute(statement)).scalars().all()
            return [to_domain(row) for row in rows]
