"""Fixture condivise dai test di integrazione. Gli import pesanti sono dentro le funzioni,
così in locale (senza FastAPI/PyJWT) la raccolta dei test non fallisce."""

from __future__ import annotations

import time
from collections.abc import Callable

import pytest

from integration_support import AUDIENCE, ISSUER, SigningKey, generate_ed25519


@pytest.fixture(scope="session")
def signing_key() -> SigningKey:
    return generate_ed25519()


@pytest.fixture(scope="session")
def make_token(signing_key: SigningKey) -> Callable[..., str]:
    import jwt

    def _make(
        sub: str,
        role: str = "citizen",
        *,
        expires_in: int = 3600,
        issuer: str = ISSUER,
        audience: str = AUDIENCE,
        key: SigningKey | None = None,
        municipality_code: str | None = None,
        drop: tuple[str, ...] = (),
    ) -> str:
        now = int(time.time())
        claims: dict[str, object] = {
            "sub": sub,
            "role": role,
            "iss": issuer,
            "aud": audience,
            "iat": now,
            "exp": now + expires_in,
        }
        if municipality_code:
            claims["municipality_code"] = municipality_code
        for name in drop:
            claims.pop(name)
        return jwt.encode(claims, (key or signing_key).private_pem, algorithm="EdDSA")

    return _make


@pytest.fixture
def bearer(make_token: Callable[..., str]) -> Callable[..., dict[str, str]]:
    def _bearer(sub: str, role: str = "citizen", **kwargs: object) -> dict[str, str]:
        return {"Authorization": f"Bearer {make_token(sub, role, **kwargs)}"}

    return _bearer
