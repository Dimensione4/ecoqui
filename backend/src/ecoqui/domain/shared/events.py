from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True, slots=True, kw_only=True)
class DomainEvent:
    """Fatto accaduto nel dominio, immutabile. `occurred_at` è sempre in UTC."""

    occurred_at: datetime


class EventRecorder:
    """Mixin per aggregati che raccolgono eventi da pubblicare dopo il commit.

    La sottoclasse dichiara il campo `_events: list[DomainEvent]`.
    """

    __slots__ = ()

    _events: list[DomainEvent]

    def _record(self, event: DomainEvent) -> None:
        self._events.append(event)

    def pull_events(self) -> list[DomainEvent]:
        events = list(self._events)
        self._events.clear()
        return events
