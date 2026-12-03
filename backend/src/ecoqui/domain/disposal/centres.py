"""Centri di raccolta (isole ecologiche) e i loro orari di apertura reali.

Regole pure: valori, orari, "aperto adesso?" e lettura del sottoinsieme più comune della
sintassi `opening_hours` di OpenStreetMap. Gli orari si interpretano sempre nel fuso
Europe/Rome, perché sono quelli esposti dal Comune, non quelli del server.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.reports.actor import validate_municipality_code
from ecoqui.domain.shared.errors import DomainValidationError

ROME = ZoneInfo("Europe/Rome")
MIN_WEEKDAY = 1  # lunedì (ISO)
MAX_WEEKDAY = 7  # domenica (ISO)


@dataclass(frozen=True, slots=True)
class Municipality:
    """Un Comune: codice ISTAT a 6 cifre e nome."""

    code: str
    name: str

    def __post_init__(self) -> None:
        validate_municipality_code(self.code)
        if not self.name.strip():
            raise DomainValidationError("Nome del Comune mancante", code="municipality.name")


@dataclass(frozen=True, slots=True)
class OpeningInterval:
    """Una fascia di apertura in un giorno della settimana (ISO: lunedì = 1 ... domenica = 7)."""

    weekday: int
    opens: time
    closes: time

    def __post_init__(self) -> None:
        if not MIN_WEEKDAY <= self.weekday <= MAX_WEEKDAY:
            raise DomainValidationError("Giorno della settimana non valido", code="centre.weekday")
        if self.opens >= self.closes:
            raise DomainValidationError(
                "L'apertura deve precedere la chiusura", code="centre.interval"
            )


@dataclass(frozen=True, slots=True)
class CollectionCentre:
    id: str
    name: str
    municipality_code: str | None
    municipality_name: str | None
    address: str | None
    location: GeoPoint
    opening_hours: tuple[OpeningInterval, ...]
    opening_hours_raw: str | None
    source_name: str
    source_url: str | None
    verified_on: date | None

    def __post_init__(self) -> None:
        validate_municipality_code(self.municipality_code)
        if not self.id.strip() or not self.name.strip() or not self.source_name.strip():
            raise DomainValidationError("Centro di raccolta incompleto", code="centre.incomplete")


def _require_aware(moment: datetime) -> None:
    if moment.tzinfo is None:
        raise DomainValidationError("Data senza fuso orario", code="time.naive")


def is_open(centre: CollectionCentre, at: datetime) -> bool:
    """Il centro è aperto nell'istante `at`? (apre incluso, chiude escluso; ora di Roma)."""
    _require_aware(at)
    local = at.astimezone(ROME)
    now = local.time()
    return any(
        i.weekday == local.isoweekday() and i.opens <= now < i.closes for i in centre.opening_hours
    )


def next_opening(centre: CollectionCentre, at: datetime) -> datetime | None:
    """Il prossimo momento in cui il centro apre, strettamente dopo `at` (ora di Roma).

    `None` se gli orari non sono noti o il centro non apre nei prossimi 7 giorni.
    """
    _require_aware(at)
    local = at.astimezone(ROME)
    best: datetime | None = None
    for offset in range(8):  # oggi e i 7 giorni successivi: copre una settimana intera
        day = local.date() + timedelta(days=offset)
        for interval in centre.opening_hours:
            if interval.weekday != day.isoweekday():
                continue
            candidate = datetime.combine(day, interval.opens, tzinfo=ROME)
            if candidate > local and (best is None or candidate < best):
                best = candidate
        if best is not None:
            return best
    return None


# ── orari OpenStreetMap ────────────────────────────────────────────────────
_DAYS = {"Mo": 1, "Tu": 2, "We": 3, "Th": 4, "Fr": 5, "Sa": 6, "Su": 7}
_RULE = re.compile(r"^(?P<days>[A-Za-z]{2}(?:\s*[-,]\s*[A-Za-z]{2})*)\s+(?P<times>.+)$")
_SPAN = re.compile(r"^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$")
_PUBLIC_HOLIDAY = "PH"


def parse_opening_hours(raw: str | None) -> tuple[OpeningInterval, ...]:
    """Legge il sottoinsieme comune di `opening_hours` di OSM. Non solleva mai.

    Supportati: giorni (`Mo`, `Mo,We`, `Mo-Fr`), fasce `HH:MM-HH:MM` separate da virgola,
    `off`, regole separate da `;` (la successiva ha la precedenza sugli stessi giorni).
    `PH` (festivi) è ignorato. Qualsiasi altra sintassi (`24/7`, `sunrise`, mesi, settimane,
    fasce notturne...) dà una tupla vuota: meglio non dire nulla che dire una cosa sbagliata.
    """
    if raw is None or not raw.strip():
        return ()
    by_day: dict[int, list[tuple[time, time]]] = {}
    try:
        for rule in (part.strip() for part in raw.split(";")):
            if rule and not _apply_rule(rule, by_day):
                return ()
        return tuple(
            OpeningInterval(weekday=day, opens=opens, closes=closes)
            for day in sorted(by_day)
            for opens, closes in sorted(by_day[day])
        )
    except (ValueError, DomainValidationError):
        return ()


def _apply_rule(rule: str, by_day: dict[int, list[tuple[time, time]]]) -> bool:
    """Applica una regola; `False` se la sintassi non è supportata."""
    match = _RULE.fullmatch(rule)
    if match is None:
        return False
    days = _parse_days(match["days"])
    if days is None:
        return False
    spans = _parse_spans(match["times"])
    if spans is None:
        return False
    for day in days:
        if spans:
            by_day[day] = list(spans)
        else:
            by_day.pop(day, None)  # `off`
    return True


def _parse_days(text: str) -> list[int] | None:
    """Giorni di una regola; lista vuota per `PH` (festivi, ignorati); `None` se sconosciuti."""
    days: list[int] = []
    for item in (part.strip() for part in text.split(",")):
        first, _, last = (side.strip().capitalize() for side in item.partition("-"))
        if first.upper() == _PUBLIC_HOLIDAY and not last:
            continue
        if first not in _DAYS or (last and last not in _DAYS):
            return None
        start, end = _DAYS[first], _DAYS[last or first]
        # Gli intervalli possono "girare" sulla domenica (Sa-Mo).
        span = (end - start) % 7
        days.extend((start - 1 + step) % 7 + 1 for step in range(span + 1))
    return days


def _parse_spans(text: str) -> list[tuple[time, time]] | None:
    """Fasce orarie di una regola; lista vuota per `off`; `None` se non supportate."""
    cleaned = text.strip()
    if cleaned.lower() == "off":
        return []
    spans: list[tuple[time, time]] = []
    for part in cleaned.split(","):
        match = _SPAN.fullmatch(part.strip())
        if match is None:
            return None
        h1, m1, h2, m2 = (int(group) for group in match.groups())
        opens, closes = time(h1, m1), time(h2, m2)  # `24:00` o minuti > 59 sollevano ValueError
        if opens >= closes:
            return None
        spans.append((opens, closes))
    return spans
