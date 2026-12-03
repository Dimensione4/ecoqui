"""Classificatore spento: per avviare Ecoqui prima di configurare un provider AI."""

from collections.abc import Sequence

from ecoqui.domain.reports.waste import Classification


class ClassifierDisabledError(RuntimeError):
    """Nessun provider AI configurato."""


class DisabledClassifier:
    """Non classifica mai: il servizio registra la segnalazione e la manda in revisione umana."""

    async def classify(self, images: Sequence[bytes], *, hint: str = "") -> Classification:
        raise ClassifierDisabledError("Classificazione automatica non configurata")
