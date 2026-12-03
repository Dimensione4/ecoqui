"""`/v1/me/profile`: profilo pubblico di chi segnala."""

from __future__ import annotations

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("multipart")
pytest.importorskip("jwt")
pytest.importorskip("cryptography")

from test_api_reports import make_client

pytestmark = pytest.mark.integration

URL = "/v1/me/profile"
AVATARS = [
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


@pytest.fixture
def client(signing_key):
    return make_client(signing_key)


def test_requires_authentication(client):
    assert client.get(URL).status_code == 401
    assert client.put(URL, json={"display_name": "Mario"}).status_code == 401


def test_default_profile_when_never_set(client, bearer):
    response = client.get(URL, headers=bearer("u-1"))
    assert response.status_code == 200
    assert response.json() == {"display_name": None, "avatar": "seedling"}


def test_put_saves_and_get_returns_it_per_user(client, bearer):
    saved = client.put(
        URL,
        json={"display_name": "  Maria D'Angelo-Rossi  ", "avatar": "owl"},
        headers=bearer("u-1"),
    )
    assert saved.status_code == 200
    assert saved.json() == {"display_name": "Maria D'Angelo-Rossi", "avatar": "owl"}
    assert client.get(URL, headers=bearer("u-1")).json() == saved.json()
    assert client.get(URL, headers=bearer("u-2")).json() == {
        "display_name": None,
        "avatar": "seedling",
    }


def test_put_replaces_the_profile_and_can_clear_the_name(client, bearer):
    client.put(URL, json={"display_name": "Mario", "avatar": "fox"}, headers=bearer("u-1"))
    cleared = client.put(URL, json={"display_name": "  ", "avatar": "leaf"}, headers=bearer("u-1"))
    assert cleared.json() == {"display_name": None, "avatar": "leaf"}
    reset = client.put(URL, json={}, headers=bearer("u-1"))
    assert reset.json() == {"display_name": None, "avatar": "seedling"}


@pytest.mark.parametrize("avatar", AVATARS)
def test_every_documented_avatar_is_accepted(client, bearer, avatar):
    response = client.put(URL, json={"avatar": avatar}, headers=bearer("u-1"))
    assert response.json()["avatar"] == avatar


@pytest.mark.parametrize(
    "name",
    [
        "a",
        "x" * 31,
        "http://spam.it",
        "visita www.spam.it",
        "mario@example.com",
        "Mario<script>",
        "Mario!",
        "a\nb",
    ],
)
def test_invalid_display_names_are_rejected(client, bearer, name):
    response = client.put(URL, json={"display_name": name}, headers=bearer("u-1"))
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "profile.display_name"


def test_unknown_avatar_and_extra_fields_are_rejected(client, bearer):
    assert client.put(URL, json={"avatar": "dragon"}, headers=bearer("u-1")).status_code == 422
    assert client.put(URL, json={"role": "admin"}, headers=bearer("u-1")).status_code == 422


def test_profile_endpoints_use_the_write_rate_limit(signing_key, bearer):
    limited = make_client(signing_key, rate_limit=2)
    codes = [limited.get(URL, headers=bearer("u-1")).status_code for _ in range(3)]
    assert codes == [200, 200, 429]
