"""Verifica OIDC con un JWKS finto (niente rete): rotazione, cache, algoritmi, ruoli."""

import asyncio
import base64
import hashlib
import hmac
import json
import time

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from jwt.algorithms import ECAlgorithm, OKPAlgorithm, RSAAlgorithm

from ecoqui.adapters.inbound.http.auth import AuthenticationError, AuthServiceUnavailable
from ecoqui.adapters.inbound.http.oidc import JwksKeyProvider, OidcTokenVerifier
from ecoqui.adapters.inbound.http.zitadel_roles import ROLES_CLAIM
from ecoqui.domain.reports.actor import Role

ISSUER = "https://auth.example.test"
AUDIENCE = "290000000000000001"
JWKS_URL = "https://auth.example.test/oauth/v2/keys"


class Key:
    """Una coppia di chiavi con il suo `kid`, e il JWK pubblico da pubblicare."""

    def __init__(self, kid, private, algorithm, to_jwk):
        self.kid = kid
        self.algorithm = algorithm
        self.private_pem = private.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
        self.public_pem = private.public_key().public_bytes(
            serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
        )
        self.jwk = {**to_jwk(private.public_key(), as_dict=True), "kid": kid, "use": "sig"}

    def sign(self, claims, *, algorithm=None, headers=None):
        return jwt.encode(
            claims,
            self.private_pem,
            algorithm=algorithm or self.algorithm,
            headers={"kid": self.kid, **(headers or {})},
        )


def rsa_key(kid):
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return Key(kid, private, "RS256", RSAAlgorithm.to_jwk)


RSA1, RSA2 = rsa_key("rsa-1"), rsa_key("rsa-2")
EC1 = Key("ec-1", ec.generate_private_key(ec.SECP256R1()), "ES256", ECAlgorithm.to_jwk)
ED1 = Key("ed-1", Ed25519PrivateKey.generate(), "EdDSA", OKPAlgorithm.to_jwk)


class FakeIdp:
    """Serve discovery e JWKS; conta le richieste; si può rompere o ruotare."""

    def __init__(self, *keys):
        self.keys = [k.jwk for k in keys]
        self.calls = []
        self.fail = False
        self.discovery_issuer = ISSUER

    async def fetch(self, url):
        self.calls.append(url)
        await asyncio.sleep(0)
        if self.fail:
            raise ConnectionError("IdP spento")
        if url == ISSUER + "/.well-known/openid-configuration":
            return {"issuer": self.discovery_issuer, "jwks_uri": JWKS_URL}
        if url == JWKS_URL:
            return {"keys": list(self.keys)}
        raise AssertionError(f"URL inatteso: {url}")

    @property
    def jwks_calls(self):
        return [u for u in self.calls if u == JWKS_URL]


class Clock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


def build(idp, clock=None, *, jwks_url=None, audience=AUDIENCE):
    clock = clock or Clock()
    provider = JwksKeyProvider(
        issuer=ISSUER, jwks_url=jwks_url, fetch=idp.fetch, clock=clock, min_refresh_interval_s=30
    )
    return OidcTokenVerifier(issuer=ISSUER, audience=audience, keys=provider)


def claims(**overrides):
    now = int(time.time())
    base = {"sub": "u-1", "iss": ISSUER, "aud": [AUDIENCE, "altro"], "iat": now, "exp": now + 600}
    merged = {**base, **overrides}
    return {k: v for k, v in merged.items() if v is not None}


def verify(verifier, token):
    return asyncio.run(verifier.verify(token))


def b64(data):
    return base64.urlsafe_b64encode(json.dumps(data).encode()).rstrip(b"=")


# ── firme e claim ──────────────────────────────────────────────────────────
@pytest.mark.parametrize("key", [RSA1, EC1, ED1], ids=["RS256", "ES256", "EdDSA"])
def test_valid_token_for_each_allowed_algorithm(key):
    verifier = build(FakeIdp(RSA1, EC1, ED1))
    actor = verify(verifier, key.sign(claims()))
    assert actor.user_id == "u-1"
    assert actor.role is Role.CITIZEN


def test_audience_can_be_a_string_or_a_list():
    verifier = build(FakeIdp(RSA1))
    assert verify(verifier, RSA1.sign(claims(aud=AUDIENCE))).user_id == "u-1"
    assert verify(verifier, RSA1.sign(claims(aud=["x", AUDIENCE]))).user_id == "u-1"


@pytest.mark.parametrize(
    "bad",
    [
        {"exp": int(time.time()) - 3600},
        {"iss": "https://evil.test"},
        {"aud": "altro-progetto"},
        {"aud": ["a", "b"]},
        {"exp": None},
        {"iss": None},
        {"aud": None},
        {"sub": None},
        {"sub": ""},
        {"sub": "x" * 200},
    ],
)
def test_invalid_claims_are_rejected(bad):
    verifier = build(FakeIdp(RSA1))
    with pytest.raises(AuthenticationError):
        verify(verifier, RSA1.sign(claims(**bad)))


def test_clock_skew_of_30_seconds_is_tolerated_but_not_more():
    verifier = build(FakeIdp(RSA1))
    assert verify(verifier, RSA1.sign(claims(exp=int(time.time()) - 10))).user_id == "u-1"
    with pytest.raises(AuthenticationError):
        verify(verifier, RSA1.sign(claims(exp=int(time.time()) - 120)))


def test_token_signed_by_a_key_not_in_the_jwks_is_rejected():
    verifier = build(FakeIdp(RSA1))
    stranger = Key("rsa-1", rsa.generate_private_key(65537, 2048), "RS256", RSAAlgorithm.to_jwk)
    with pytest.raises(AuthenticationError):  # stesso kid, firma di un'altra chiave
        verify(verifier, stranger.sign(claims()))


# ── algoritmi ──────────────────────────────────────────────────────────────
def test_symmetric_and_none_algorithms_are_rejected():
    verifier = build(FakeIdp(RSA1))
    hs = jwt.encode(
        claims(), "segreto-lungo-abbastanza-per-hs256-xxxxxxxx", "HS256", headers={"kid": "rsa-1"}
    )
    with pytest.raises(AuthenticationError, match="Algoritmo"):
        verify(verifier, hs)

    unsigned = (b64({"alg": "none", "kid": "rsa-1"}) + b"." + b64(claims()) + b".").decode()
    with pytest.raises(AuthenticationError, match="Algoritmo"):
        verify(verifier, unsigned)


def test_hs256_signed_with_the_public_key_is_rejected_without_even_fetching_keys():
    idp = FakeIdp(RSA1)
    verifier = build(idp)
    signing_input = b64({"alg": "HS256", "typ": "JWT", "kid": "rsa-1"}) + b"." + b64(claims())
    mac = hmac.new(RSA1.public_pem, signing_input, hashlib.sha256).digest()
    forged = (signing_input + b"." + base64.urlsafe_b64encode(mac).rstrip(b"=")).decode()

    with pytest.raises(AuthenticationError, match="Algoritmo"):
        verify(verifier, forged)
    assert idp.calls == []


@pytest.mark.parametrize("alg", ["RS384", "RS512", "PS256", "ES384", "ES512", "HS512"])
def test_algorithms_outside_the_allowed_list_are_rejected(alg):
    verifier = build(FakeIdp(RSA1))
    header = b64({"alg": alg, "kid": "rsa-1"})
    forged = (header + b"." + b64(claims()) + b"." + b"AAAA").decode()
    with pytest.raises(AuthenticationError, match="Algoritmo"):
        verify(verifier, forged)


def test_algorithm_must_match_the_key_type():
    verifier = build(FakeIdp(RSA1, EC1))
    # Intestazione ES256 con il kid di una chiave RSA (e firma a caso): rifiutato dal tipo.
    forged = (b64({"alg": "ES256", "kid": "rsa-1"}) + b"." + b64(claims()) + b".AAAA").decode()
    with pytest.raises(AuthenticationError, match="incompatibile"):
        verify(verifier, forged)
    forged = (b64({"alg": "RS256", "kid": "ec-1"}) + b"." + b64(claims()) + b".AAAA").decode()
    with pytest.raises(AuthenticationError, match="incompatibile"):
        verify(verifier, forged)


def test_garbage_and_missing_kid_are_rejected():
    verifier = build(FakeIdp(RSA1))
    for junk in ("", "abc", "a.b.c", "non.un.jwt"):
        with pytest.raises(AuthenticationError):
            verify(verifier, junk)
    no_kid = jwt.encode(claims(), RSA1.private_pem, algorithm="RS256")
    with pytest.raises(AuthenticationError, match="kid"):
        verify(verifier, no_kid)


def test_keys_for_encryption_are_ignored():
    enc = {**RSA2.jwk, "use": "enc"}
    idp = FakeIdp(RSA1)
    idp.keys.append(enc)
    verifier = build(idp)
    assert verify(verifier, RSA1.sign(claims())).user_id == "u-1"
    with pytest.raises(AuthenticationError):
        verify(verifier, RSA2.sign(claims()))


# ── cache, rotazione, disponibilità ────────────────────────────────────────
def test_keys_are_cached_across_requests():
    idp = FakeIdp(RSA1)
    verifier = build(idp)
    for _ in range(5):
        verify(verifier, RSA1.sign(claims()))
    assert len(idp.jwks_calls) == 1


def test_concurrent_first_requests_trigger_a_single_download():
    idp = FakeIdp(RSA1)
    verifier = build(idp)

    async def burst():
        return await asyncio.gather(*(verifier.verify(RSA1.sign(claims())) for _ in range(10)))

    assert len(asyncio.run(burst())) == 10
    assert len(idp.jwks_calls) == 1


def test_kid_rotation_triggers_a_refresh():
    idp, clock = FakeIdp(RSA1), Clock()
    verifier = build(idp, clock)
    verify(verifier, RSA1.sign(claims()))

    idp.keys = [RSA1.jwk, RSA2.jwk]  # il provider ruota: arriva una chiave nuova
    clock.t += 31
    assert verify(verifier, RSA2.sign(claims())).user_id == "u-1"

    assert len(idp.jwks_calls) == 2
    assert verify(verifier, RSA1.sign(claims())).user_id == "u-1"  # la vecchia vale ancora
    assert len(idp.jwks_calls) == 2


def test_unknown_kid_after_refresh_is_401_and_does_not_hammer_the_provider():
    idp, clock = FakeIdp(RSA1), Clock()
    verifier = build(idp, clock)
    verify(verifier, RSA1.sign(claims()))
    assert len(idp.jwks_calls) == 1

    clock.t += 31
    with pytest.raises(AuthenticationError, match="kid"):
        verify(verifier, RSA2.sign(claims()))  # ricarica, ma RSA2 non c'è
    assert len(idp.jwks_calls) == 2

    for _ in range(20):  # raffica di kid inventati entro l'intervallo minimo
        with pytest.raises(AuthenticationError):
            verify(verifier, RSA2.sign(claims()))
    assert len(idp.jwks_calls) == 2

    clock.t += 31  # passato l'intervallo si può riprovare
    with pytest.raises(AuthenticationError):
        verify(verifier, RSA2.sign(claims()))
    assert len(idp.jwks_calls) == 3


def test_unknown_kid_right_after_loading_does_not_cause_a_second_download():
    idp = FakeIdp(RSA1)
    verifier = build(idp)
    with pytest.raises(AuthenticationError):
        verify(verifier, RSA2.sign(claims()))
    assert len(idp.jwks_calls) == 1


def test_cache_expires_after_ttl_and_a_failed_refresh_keeps_the_old_keys():
    idp, clock = FakeIdp(RSA1), Clock()
    verifier = build(idp, clock)
    verify(verifier, RSA1.sign(claims()))

    clock.t += 3601  # TTL scaduto
    idp.fail = True
    assert verify(verifier, RSA1.sign(claims())).user_id == "u-1"  # chiavi vecchie
    assert len(idp.jwks_calls) == 2  # ha provato a ricaricare

    idp.fail = False
    clock.t += 31
    verify(verifier, RSA1.sign(claims()))
    assert len(idp.jwks_calls) == 3


def test_provider_down_at_first_use_is_service_unavailable_not_401():
    idp = FakeIdp(RSA1)
    idp.fail = True
    clock = Clock()
    verifier = build(idp, clock)

    with pytest.raises(AuthServiceUnavailable):
        verify(verifier, RSA1.sign(claims()))
    calls = len(idp.calls)
    with pytest.raises(AuthServiceUnavailable):  # subito dopo: nessun nuovo tentativo
        verify(verifier, RSA1.sign(claims()))
    assert len(idp.calls) == calls

    idp.fail = False
    clock.t += 31
    assert verify(verifier, RSA1.sign(claims())).user_id == "u-1"


def test_malformed_jwks_is_unavailable():
    for broken in ({"keys": "no"}, {"keys": []}, {}):
        idp = FakeIdp()
        idp.keys = broken.get("keys", [])
        if not isinstance(idp.keys, list):

            async def fetch(url, doc=broken):
                return doc

            idp.fetch = fetch
        with pytest.raises(AuthServiceUnavailable):
            verify(build(idp, jwks_url=JWKS_URL), RSA1.sign(claims()))


# ── discovery ──────────────────────────────────────────────────────────────
def test_jwks_url_is_discovered_when_not_configured_and_cached():
    idp = FakeIdp(RSA1)
    verifier = build(idp)
    verify(verifier, RSA1.sign(claims()))
    assert idp.calls == [ISSUER + "/.well-known/openid-configuration", JWKS_URL]
    verify(verifier, RSA1.sign(claims()))
    assert len(idp.calls) == 2


def test_configured_jwks_url_skips_discovery():
    idp = FakeIdp(RSA1)
    verify(build(idp, jwks_url=JWKS_URL), RSA1.sign(claims()))
    assert idp.calls == [JWKS_URL]


def test_discovery_with_a_different_issuer_is_refused():
    idp = FakeIdp(RSA1)
    idp.discovery_issuer = "https://evil.test"
    with pytest.raises(AuthServiceUnavailable):
        verify(build(idp), RSA1.sign(claims()))
    assert idp.jwks_calls == []


def test_discovery_pointing_to_plain_http_is_refused():
    idp = FakeIdp(RSA1)
    original = idp.fetch

    async def fetch(url):
        document = await original(url)
        if "jwks_uri" in document:
            document["jwks_uri"] = "http://evil.test/keys"
        return document

    idp.fetch = fetch
    with pytest.raises(AuthServiceUnavailable):
        verify(build(idp), RSA1.sign(claims()))


# ── ruoli Zitadel nel token ────────────────────────────────────────────────
def roles(*names):
    return {n: {"290000000000000099": "dimensione4.test"} for n in names}


def test_roles_from_the_token_become_the_actor():
    verifier = build(FakeIdp(RSA1))

    admin = verify(verifier, RSA1.sign(claims(**{ROLES_CLAIM: roles("admin")})))
    assert admin.role is Role.ADMIN

    operator = verify(verifier, RSA1.sign(claims(**{ROLES_CLAIM: roles("municipality.016018")})))
    assert (operator.role, operator.municipality_code) == (Role.MUNICIPALITY, "016018")

    per_project = f"urn:zitadel:iam:org:project:{AUDIENCE}:roles"
    scoped = verify(verifier, RSA1.sign(claims(**{per_project: roles("municipality.016024")})))
    assert scoped.municipality_code == "016024"

    assert verify(verifier, RSA1.sign(claims())).role is Role.CITIZEN


def test_token_with_ambiguous_or_invalid_roles_is_rejected_with_a_clear_message():
    verifier = build(FakeIdp(RSA1))

    ambiguous = roles("municipality.016018", "municipality.016024")
    with pytest.raises(AuthenticationError) as err:
        verify(verifier, RSA1.sign(claims(**{ROLES_CLAIM: ambiguous})))
    assert err.value.code == "auth.ambiguous_roles"
    assert "più Comuni" in err.value.public_message

    with pytest.raises(AuthenticationError) as err:
        verify(verifier, RSA1.sign(claims(**{ROLES_CLAIM: roles("municipality.16018")})))
    assert err.value.code == "auth.invalid_roles"


def test_legacy_role_claim_is_not_trusted_in_oidc_mode():
    verifier = build(FakeIdp(RSA1))
    actor = verify(verifier, RSA1.sign(claims(role="admin", municipality_code="016018")))
    assert actor.role is Role.CITIZEN
