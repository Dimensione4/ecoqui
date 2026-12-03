import pytest

from ecoqui.domain.profiles.profile import (
    ANONYMOUS_NAME,
    Avatar,
    PublicProfile,
    validate_display_name,
)
from ecoqui.domain.shared.errors import DomainValidationError


def test_avatars_are_exactly_the_agreed_keys():
    assert [a.value for a in Avatar] == [
        "seedling",
        "deciduous_tree",
        "recycling",
        "broom",
        "leaf",
        "sunflower",
        "hedgehog",
        "fox",
        "owl",
        "honeybee",
        "turtle",
        "globe",
    ]


def test_default_profile_is_a_seedling_without_a_name():
    profile = PublicProfile("u-1")
    assert profile.display_name is None
    assert profile.avatar is Avatar.SEEDLING
    assert profile.shown_name == ANONYMOUS_NAME == "Un cittadino"


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("Mario", "Mario"),
        ("  Mario Rossi  ", "Mario Rossi"),
        ("Niccolò", "Niccolò"),
        ("Zoë_99", "Zoë_99"),
        ("D'Angelo", "D'Angelo"),
        ("D’Angelo", "D’Angelo"),
        ("Anna-Maria S.", "Anna-Maria S."),
        ("ab", "ab"),
        ("x" * 30, "x" * 30),
        (None, None),
        ("", None),
        ("   ", None),
    ],
)
def test_valid_display_names(raw, expected):
    assert validate_display_name(raw) == expected


@pytest.mark.parametrize(
    "raw",
    [
        "a",
        " a ",
        "x" * 31,
        "http://x.it",
        "HTTPS è bello",
        "www.sito.it",
        "WWW pippo",
        "mario@posta.it",
        "Mario!",
        "Mario<b>",
        "Mario\nRossi",
        "Mario/Rossi",
        "😀😀",
    ],
)
def test_invalid_display_names(raw):
    with pytest.raises(DomainValidationError) as error:
        validate_display_name(raw)
    assert error.value.code == "profile.display_name"


def test_profile_normalises_its_name_and_requires_a_user():
    assert PublicProfile("u-1", "  Luca  ", Avatar.FOX).shown_name == "Luca"
    with pytest.raises(DomainValidationError):
        PublicProfile(" ")
    with pytest.raises(DomainValidationError):
        PublicProfile("u-1", "http://x")


def test_profile_accepts_the_avatar_as_a_plain_string_key():
    assert PublicProfile("u-1", None, "owl").avatar is Avatar.OWL  # type: ignore[arg-type]
    with pytest.raises(ValueError, match="dragon"):
        PublicProfile("u-1", None, "dragon")  # type: ignore[arg-type]
