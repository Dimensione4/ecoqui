import asyncio
import base64
import hashlib
import hmac
import json
import time

import pytest

jwt = pytest.importorskip("jwt")
pytest.importorskip("cryptography")

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from ecoqui.adapters.inbound.http.auth import AuthenticationError, JwtVerifier
from ecoqui.domain.reports.actor import Role

ISS, AUD = "https://auth.test", "ecoqui-test"


def pem_pair(private_key):
    private = private_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode()
    public = (
        private_key.public_key()
        .public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
        .decode()
    )
    return private, public


ED_PRIVATE, ED_PUBLIC = pem_pair(Ed25519PrivateKey.generate())
EC_PRIVATE, EC_PUBLIC = pem_pair(ec.generate_private_key(ec.SECP256R1()))


def token(private=ED_PRIVATE, alg="EdDSA", **overrides):
    now = int(time.time())
    claims = {"sub": "u-1", "iss": ISS, "aud": AUD, "iat": now, "exp": now + 600, **overrides}
    claims = {k: v for k, v in claims.items() if v is not None}
    return jwt.encode(claims, private, algorithm=alg)


class SyncVerifier:
    """Adatta `JwtVerifier.verify` (async) ai test, che sono sincroni."""

    def __init__(self, public):
        self._inner = JwtVerifier(public_key=public, issuer=ISS, audience=AUD)

    def verify(self, raw):
        return asyncio.run(self._inner.verify(raw))


def verifier(public=ED_PUBLIC):
    return SyncVerifier(public)


def b64(data):
    return base64.urlsafe_b64encode(json.dumps(data).encode()).rstrip(b"=")


def test_valid_eddsa_token_becomes_actor_with_default_role():
    actor = verifier().verify(token())
    assert actor.user_id == "u-1"
    assert actor.role is Role.CITIZEN
    assert actor.municipality_code is None


def test_valid_es256_token_is_accepted_too():
    es_token = token(EC_PRIVATE, "ES256", role="municipality", municipality_code="016018")
    actor = verifier(EC_PUBLIC).verify(es_token)
    assert actor.role is Role.MUNICIPALITY
    assert actor.is_authority
    assert actor.municipality_code == "016018"


@pytest.mark.parametrize(
    "bad",
    [
        lambda: token(exp=int(time.time()) - 3600),
        lambda: token(iss="https://evil"),
        lambda: token(aud="altra-api"),
        lambda: token(exp=None),
        lambda: token(iss=None),
        lambda: token(aud=None),
        lambda: token(sub=None),
        lambda: token(sub=""),
        lambda: token(sub="x" * 200),
        lambda: token(sub=123),
        lambda: token(role="superuser"),
        lambda: token(municipality_code=16018),
        lambda: token(role="municipality"),  # operatore senza Comune
        lambda: token(role="municipality", municipality_code="16018"),  # 5 cifre
        lambda: token(role="municipality", municipality_code="01601A"),
        lambda: token(role="municipality", municipality_code=""),
        lambda: token(role="citizen", municipality_code="abc"),
        lambda: token(pem_pair(Ed25519PrivateKey.generate())[0]),  # firmato da un'altra chiave
        lambda: "non.un.jwt",
        lambda: "",
    ],
)
def test_invalid_tokens_are_rejected(bad):
    with pytest.raises(AuthenticationError):
        verifier().verify(bad())


def test_admin_needs_no_municipality_and_operator_keeps_its_own():
    admin = verifier().verify(token(role="admin"))
    assert admin.role is Role.ADMIN
    assert admin.governs("016018") and admin.governs(None)

    operator = verifier().verify(token(role="municipality", municipality_code="016018"))
    assert operator.governs("016018")
    assert not operator.governs("016999")


def test_alg_none_is_rejected():
    payload = {"sub": "u-evil", "iss": ISS, "aud": AUD, "exp": 4_102_444_800}
    forged = (b64({"alg": "none", "typ": "JWT"}) + b"." + b64(payload) + b".").decode()
    with pytest.raises(AuthenticationError):
        verifier().verify(forged)


def test_hmac_with_public_key_as_secret_is_rejected():
    payload = {"sub": "u-evil", "iss": ISS, "aud": AUD, "exp": 4_102_444_800}
    signing_input = b64({"alg": "HS256", "typ": "JWT"}) + b"." + b64(payload)
    mac = hmac.new(ED_PUBLIC.encode(), signing_input, hashlib.sha256).digest()
    forged = (signing_input + b"." + base64.urlsafe_b64encode(mac).rstrip(b"=")).decode()
    with pytest.raises(AuthenticationError):
        verifier().verify(forged)


def test_es256_token_is_not_accepted_against_an_ed25519_key():
    with pytest.raises(AuthenticationError):
        verifier(ED_PUBLIC).verify(token(EC_PRIVATE, "ES256"))


def test_small_clock_skew_is_tolerated_but_not_a_big_one():
    assert verifier().verify(token(exp=int(time.time()) - 5)).user_id == "u-1"
    with pytest.raises(AuthenticationError):
        verifier().verify(token(exp=int(time.time()) - 120))
