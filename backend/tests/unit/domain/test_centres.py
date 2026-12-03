"""Centri di raccolta: valori, orari, "aperto adesso?" e lettura degli orari OSM."""

from datetime import UTC, date, datetime, time, timedelta, timezone

import pytest

from ecoqui.domain.disposal.centres import (
    ROME,
    CollectionCentre,
    Municipality,
    OpeningInterval,
    is_open,
    next_opening,
    parse_opening_hours,
)
from ecoqui.domain.geo.point import GeoPoint
from ecoqui.domain.shared.errors import DomainValidationError

BARIANO_HOURS = "Mo,We 14:00-17:00; Sa 09:00-12:00,14:00-17:00"


def interval(weekday: int, opens: str, closes: str) -> OpeningInterval:
    return OpeningInterval(weekday, time.fromisoformat(opens), time.fromisoformat(closes))


def make_centre(raw: str | None = BARIANO_HOURS, **overrides) -> CollectionCentre:
    data = {
        "id": "c-1",
        "name": "Isola ecologica",
        "municipality_code": "016018",
        "municipality_name": "Bariano",
        "address": "Via IV Novembre, Bariano (BG)",
        "location": GeoPoint(45.50613, 9.70098),
        "opening_hours": parse_opening_hours(raw),
        "opening_hours_raw": raw,
        "source_name": "Comune di Bariano",
        "source_url": "https://example.org/isola",
        "verified_on": date(2026, 12, 3),
    }
    data.update(overrides)
    return CollectionCentre(**data)


def rome(year, month, day, hour, minute=0) -> datetime:
    return datetime(year, month, day, hour, minute, tzinfo=ROME)


# 2026-12-07 è un lunedì, 2026-12-09 un mercoledì, 2026-12-12 un sabato, 2026-12-13 una domenica.
MON, WED, SAT, SUN = (rome(2026, 12, d, 0) for d in (7, 9, 12, 13))


# ── valori ─────────────────────────────────────────────────────────────────
@pytest.mark.parametrize("weekday", [0, 8, -1])
def test_interval_rejects_weekdays_outside_one_to_seven(weekday):
    with pytest.raises(DomainValidationError) as error:
        OpeningInterval(weekday, time(9), time(12))
    assert error.value.code == "centre.weekday"


@pytest.mark.parametrize(("opens", "closes"), [("12:00", "09:00"), ("09:00", "09:00")])
def test_interval_requires_opening_before_closing(opens, closes):
    with pytest.raises(DomainValidationError) as error:
        interval(1, opens, closes)
    assert error.value.code == "centre.interval"


def test_municipality_requires_a_six_digit_code_and_a_name():
    assert Municipality("016018", "Bariano").name == "Bariano"
    with pytest.raises(DomainValidationError):
        Municipality("16018", "Bariano")
    with pytest.raises(DomainValidationError):
        Municipality("016018", "  ")


def test_centre_validates_its_municipality_code_and_required_text():
    assert make_centre(municipality_code=None).municipality_code is None
    with pytest.raises(DomainValidationError):
        make_centre(municipality_code="abc")
    with pytest.raises(DomainValidationError):
        make_centre(name=" ")
    with pytest.raises(DomainValidationError):
        make_centre(source_name="")


# ── parser ─────────────────────────────────────────────────────────────────
def test_parses_the_bariano_schedule():
    assert parse_opening_hours(BARIANO_HOURS) == (
        interval(1, "14:00", "17:00"),
        interval(3, "14:00", "17:00"),
        interval(6, "09:00", "12:00"),
        interval(6, "14:00", "17:00"),
    )


def test_parses_a_range_of_days():
    assert parse_opening_hours("Mo-Fr 08:15-11:45") == tuple(
        interval(day, "08:15", "11:45") for day in range(1, 6)
    )


def test_parses_spaces_after_commas_and_ranges_with_two_spans():
    assert parse_opening_hours("Tu-Sa 08:00-12:00, 14:30-17:30") == tuple(
        interval(day, opens, closes)
        for day in range(2, 7)
        for opens, closes in (("08:00", "12:00"), ("14:30", "17:30"))
    )


def test_off_removes_days_and_public_holidays_are_ignored():
    assert parse_opening_hours("Su off") == ()
    assert parse_opening_hours("PH off") == ()
    assert parse_opening_hours("Mo-Fr 09:00-12:00; PH off") == tuple(
        interval(day, "09:00", "12:00") for day in range(1, 6)
    )
    assert parse_opening_hours("Mo-Fr 09:00-12:00; We off") == tuple(
        interval(day, "09:00", "12:00") for day in (1, 2, 4, 5)
    )


def test_a_later_rule_overrides_the_same_day():
    assert parse_opening_hours("Mo-Fr 09:00-12:00; Sa 09:00-12:00; Fr 14:00-18:00") == (
        interval(1, "09:00", "12:00"),
        interval(2, "09:00", "12:00"),
        interval(3, "09:00", "12:00"),
        interval(4, "09:00", "12:00"),
        interval(5, "14:00", "18:00"),
        interval(6, "09:00", "12:00"),
    )


def test_day_ranges_can_wrap_over_sunday():
    assert [i.weekday for i in parse_opening_hours("Sa-Mo 09:00-12:00")] == [1, 6, 7]


def test_parser_is_lenient_about_case_and_single_digit_hours():
    assert parse_opening_hours("mo 9:00-12:00") == (interval(1, "09:00", "12:00"),)


@pytest.mark.parametrize(
    "raw",
    [
        None,
        "",
        "   ",
        "24/7",
        "Mo-Su 08:00-sunset",
        "Jan-Mar Mo 09:00-12:00",
        "Mo[1] 09:00-12:00",
        "week 1-53 Mo 09:00-12:00",
        "Mo 22:00-02:00",  # fascia notturna: non supportata
        "Mo 09:00-24:00",
        "Mo 25:00-26:00",
        "Mo 12:00-09:00",
        "Mo 09:00-12:00 open",
        "09:00-12:00",  # senza giorni
        "Xx 09:00-12:00",
        "Mo; Tu 09:00-12:00",  # una regola non valida annulla tutto
        "Mo \x00",
        "a" * 5000,
    ],
)
def test_unsupported_or_malformed_hours_give_an_empty_tuple_and_never_raise(raw):
    assert parse_opening_hours(raw) == ()


# ── is_open ────────────────────────────────────────────────────────────────
@pytest.mark.parametrize(
    ("moment", "expected"),
    [
        (MON.replace(hour=13, minute=59), False),
        (MON.replace(hour=14), True),  # apre: incluso
        (MON.replace(hour=16, minute=59), True),
        (MON.replace(hour=17), False),  # chiude: escluso
        (WED.replace(hour=15), True),
        (SAT.replace(hour=10), True),
        (SAT.replace(hour=12), False),
        (SAT.replace(hour=13), False),
        (SAT.replace(hour=14), True),
        (SUN.replace(hour=10), False),
        (MON + timedelta(days=1, hours=15), False),  # martedì
    ],
)
def test_is_open_follows_the_schedule(moment, expected):
    assert is_open(make_centre(), moment) is expected


def test_is_open_converts_to_rome_time():
    centre = make_centre()
    # 13:30 UTC = 14:30 a Roma d'inverno (UTC+1): aperto; alle 15:30 UTC (16:30 Roma) aperto.
    assert is_open(centre, datetime(2026, 12, 7, 13, 30, tzinfo=UTC)) is True
    # 16:30 UTC = 17:30 a Roma: chiuso, anche se per l'orologio UTC sarebbe "aperto".
    assert is_open(centre, datetime(2026, 12, 7, 16, 30, tzinfo=UTC)) is False
    # In estate Roma è UTC+2: 12:30 UTC = 14:30 Roma (lunedì 8 giugno 2026).
    assert is_open(centre, datetime(2026, 6, 8, 12, 30, tzinfo=UTC)) is True
    assert is_open(centre, datetime(2026, 6, 8, 11, 30, tzinfo=UTC)) is False


def test_is_open_uses_the_rome_weekday_near_midnight():
    centre = make_centre("Mo 00:30-02:00")
    # Domenica 6 dicembre 23:45 UTC = lunedì 00:45 a Roma.
    assert is_open(centre, datetime(2026, 12, 6, 23, 45, tzinfo=UTC)) is True


def test_is_open_accepts_any_timezone_and_rejects_naive_datetimes():
    centre = make_centre()
    tokyo = timezone(timedelta(hours=9))
    assert is_open(centre, datetime(2026, 12, 7, 22, 30, tzinfo=tokyo)) is True  # 14:30 Roma
    with pytest.raises(DomainValidationError):
        is_open(centre, datetime(2026, 12, 7, 14, 30))  # noqa: DTZ001


def test_a_centre_without_known_hours_is_never_open():
    assert is_open(make_centre(None), MON.replace(hour=15)) is False


# ── next_opening ───────────────────────────────────────────────────────────
def test_next_opening_later_the_same_day():
    assert next_opening(make_centre(), MON.replace(hour=10)) == rome(2026, 12, 7, 14)


def test_next_opening_skips_to_the_next_open_day():
    assert next_opening(make_centre(), MON.replace(hour=15)) == rome(2026, 12, 9, 14)  # mercoledì
    assert next_opening(make_centre(), WED.replace(hour=18)) == rome(2026, 12, 12, 9)  # sabato


def test_next_opening_between_two_spans_of_the_same_day():
    assert next_opening(make_centre(), SAT.replace(hour=12, minute=30)) == rome(2026, 12, 12, 14)


def test_next_opening_wraps_to_the_following_week():
    assert next_opening(make_centre(), SAT.replace(hour=17)) == rome(2026, 12, 14, 14)


def test_next_opening_is_strictly_after_now():
    assert next_opening(make_centre(), MON.replace(hour=14)) == rome(2026, 12, 9, 14)


def test_next_opening_is_returned_in_rome_time_and_handles_utc_input():
    result = next_opening(make_centre(), datetime(2026, 12, 7, 9, 0, tzinfo=UTC))  # 10:00 Roma
    assert result == datetime(2026, 12, 7, 13, 0, tzinfo=UTC)
    assert result is not None
    assert result.utcoffset() == timedelta(hours=1)


def test_next_opening_is_none_without_known_hours_and_rejects_naive_datetimes():
    assert next_opening(make_centre(None), MON) is None
    with pytest.raises(DomainValidationError):
        next_opening(make_centre(), datetime(2026, 12, 7, 10))  # noqa: DTZ001
