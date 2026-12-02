"""API con verifica OIDC: token RS256 firmati da una chiave pubblicata in un JWKS finto."""

from __future__ import annotations

import asyncio
import time

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("multipart")
pytest.importorskip("jwt")
pytest.importorskip("cryptography")

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from jwt.algorithms import RSAAlgorithm
from test_api_reports import JPEG, make_client, submit

from ecoqui.adapters.inbound.http.oidc import JwksKeyProvider, OidcTokenVerifier

pytestmark = pytest.mark.integration

ISSUER = "https://auth.example.test"
PROJECT = "290000000000000001"
KID = "rsa-test-1"
ROLES = "urn:zitadel:iam:org:project:roles"

_private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_private_pem = _private.private_bytes(
    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
)
_jwk = {**RSAAlgorithm.to_jwk(_private.public_key(), as_dict=True), "kid": KID, "use": "sig"}


class FakeIdp:
    def __init__(self) -> None:
        self.up = True
        self.calls = 0

    async def fetch(self, url: str) -> dict:
        self.calls += 1
        if not self.up:
            raise ConnectionError("IdP spento")
        if url.endswith("/.well-known/openid-configuration"):
            return {"issuer": ISSUER, "jwks_uri": ISSUER + "/oauth/v2/keys"}
        return {"keys": [_jwk]}


def token(sub: str = "u-1", *, roles: dict | None = None, **overrides) -> str:
    now = int(time.time())
    claims = {"sub": sub, "iss": ISSUER, "aud": [PROJECT], "iat": now, "exp": now + 600}
    if roles is not None:
        claims[ROLES] = {name: {"1": "dimensione4.test"} for name in roles}
    claims.update(overrides)
    return jwt.encode(claims, _private_pem, algorithm="RS256", headers={"kid": KID})


def auth(raw: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {raw}"}


@pytest.fixture
def idp() -> FakeIdp:
    return FakeIdp()


@pytest.fixture
def client(signing_key, idp):
    verifier = OidcTokenVerifier(
        issuer=ISSUER, audience=PROJECT, keys=JwksKeyProvider(issuer=ISSUER, fetch=idp.fetch)
    )
    return make_client(signing_key, verifier=verifier)


def test_citizen_token_without_roles_can_report(client, idp):
    created = submit(client, auth(token("u-1")))
    assert created["is_mine"] is True
    assert created["location"]["precise"] is False
    assert idp.calls == 2  # discovery + JWKS, una volta sola
    submit(client, auth(token("u-1")))
    assert idp.calls == 2


def test_zitadel_roles_drive_permissions(client):
    created = submit(client, auth(token("u-1")))
    url = f"/v1/reports/{created['id']}"

    other = client.post(f"{url}/confirm", headers=auth(token("m-2", roles=["municipality.016999"])))
    assert other.status_code == 403
    assert other.json()["error"]["code"] == "report.other_municipality"

    citizen = client.post(f"{url}/close", headers=auth(token("u-2", roles=["volunteer"])))
    assert citizen.status_code == 409

    confirmed = client.post(
        f"{url}/confirm", headers=auth(token("m-1", roles=["municipality.016018"]))
    ).json()
    assert confirmed["status"] == "verified"
    assert confirmed["location"]["precise"] is True
    assert confirmed["reporter_id"] == "u-1"

    admin = client.get(url, headers=auth(token("a-1", roles=["admin", "municipality.016999"])))
    assert admin.json()["reporter_id"] == "u-1"


def test_ambiguous_municipality_roles_are_a_401_with_a_clear_message(client):
    ambiguous = token("m-1", roles=["municipality.016018", "municipality.016024"])

    response = client.post(
        "/v1/reports",
        data={"lat": "45.5", "lon": "9.6"},
        files=[("photos", JPEG)],
        headers=auth(ambiguous),
    )

    assert response.status_code == 401
    body = response.json()["error"]
    assert body["code"] == "auth.ambiguous_roles"
    assert "più Comuni" in body["message"]
    assert response.headers["www-authenticate"] == "Bearer"


def test_invalid_municipality_role_is_a_401(client):
    response = client.get("/v1/reports/x", headers=auth(token("m-1", roles=["municipality.16018"])))
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "auth.invalid_roles"


@pytest.mark.parametrize(
    "bad",
    [
        lambda: token(exp=int(time.time()) - 3600),
        lambda: token(iss="https://evil.test"),
        lambda: token(aud=["altro"]),
        lambda: "non.un.jwt",
        lambda: jwt.encode({"sub": "x"}, "k" * 40, algorithm="HS256", headers={"kid": KID}),
    ],
)
def test_invalid_tokens_are_401_with_a_generic_message(client, bad):
    response = client.get("/v1/reports/x", headers=auth(bad()))
    assert response.status_code == 401
    assert response.json()["error"] == {
        "code": "auth.invalid_token",
        "message": "Token non valido o scaduto",
    }


def test_identity_provider_outage_is_503_not_401(signing_key, idp):
    idp.up = False
    verifier = OidcTokenVerifier(
        issuer=ISSUER, audience=PROJECT, keys=JwksKeyProvider(issuer=ISSUER, fetch=idp.fetch)
    )
    client = make_client(signing_key, verifier=verifier)

    response = client.get("/v1/reports/x", headers=auth(token()))

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "auth.unavailable"
    assert client.get("/v1/reports/x").status_code == 404  # le letture anonime funzionano


def test_the_verifier_never_blocks_the_event_loop(idp):
    """Il fetch è una coroutine: più verifiche in parallelo condividono un solo download."""
    verifier = OidcTokenVerifier(
        issuer=ISSUER, audience=PROJECT, keys=JwksKeyProvider(issuer=ISSUER, fetch=idp.fetch)
    )

    async def burst():
        return await asyncio.gather(*(verifier.verify(token(f"u-{i}")) for i in range(20)))

    assert len(asyncio.run(burst())) == 20
    assert idp.calls == 2
