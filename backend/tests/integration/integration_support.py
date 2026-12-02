"""Costanti e helper condivisi dai test di integrazione (import pigri)."""

from __future__ import annotations

from dataclasses import dataclass

ISSUER = "https://auth.test"
AUDIENCE = "ecoqui-test"


@dataclass(frozen=True)
class SigningKey:
    private_pem: str
    public_pem: str


def generate_ed25519() -> SigningKey:
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

    private = Ed25519PrivateKey.generate()
    return SigningKey(
        private_pem=private.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        ).decode(),
        public_pem=private.public_key()
        .public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
        .decode(),
    )
