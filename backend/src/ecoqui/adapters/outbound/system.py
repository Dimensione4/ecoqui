"""Adapter di sistema: orologio, generatore di id, pubblicazione eventi su log."""

from __future__ import annotations

import logging
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime

from ecoqui.domain.reports.report import ReportId
from ecoqui.domain.shared.events import DomainEvent

logger = logging.getLogger(__name__)


class SystemClock:
    def now(self) -> datetime:
        return datetime.now(UTC)


class UuidIdGenerator:
    def new_report_id(self) -> ReportId:
        return ReportId(str(uuid.uuid4()))


class LoggingEventPublisher:
    """Scrive su log il *tipo* degli eventi e l'id della segnalazione, nient'altro.

    Niente dati personali nei log. Sostituibile con un publisher su coda/outbox.
    """

    async def publish(self, events: Sequence[DomainEvent]) -> None:
        for event in events:
            logger.info(
                "evento %s report=%s",
                type(event).__name__,
                getattr(event, "report_id", "-"),
            )
