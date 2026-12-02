"""Rate limiting. La porta è astratta: oggi in memoria, domani Redis senza toccare le route."""

from __future__ import annotations

import ipaddress
import math
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True, slots=True)
class RateLimitDecision:
    allowed: bool
    retry_after_s: int = 0


def client_identity(host: str | None) -> str:
    """Identità di un client anonimo: l'IP; per IPv6 la rete /64 (un utente ne ha milioni)."""
    if not host:
        return "ip:unknown"
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        return f"ip:{host}"
    if isinstance(address, ipaddress.IPv6Address):
        if address.ipv4_mapped is not None:
            return f"ip:{address.ipv4_mapped}"
        return f"ip:{ipaddress.ip_network(f'{address}/64', strict=False)}"
    return f"ip:{address}"


class RateLimiter(Protocol):
    async def check(self, key: str, *, limit: int | None = None) -> RateLimitDecision:
        """Registra un tentativo per `key`. `limit` sostituisce il limite di default."""
        ...


class InMemoryRateLimiter:
    """Finestra scorrevole per chiave, in memoria del processo.

    Limiti: con più processi/repliche ogni istanza conta per conto suo, e al riavvio si
    azzera. Basta per un singolo container; per la scala serve un'implementazione su Redis.
    """

    def __init__(
        self,
        *,
        limit: int,
        window_s: float = 60.0,
        clock: Callable[[], float] = time.monotonic,
        max_keys: int = 50_000,
    ) -> None:
        self._limit = limit
        self._window_s = window_s
        self._clock = clock
        self._max_keys = max_keys
        self._hits: dict[str, deque[float]] = {}

    async def check(self, key: str, *, limit: int | None = None) -> RateLimitDecision:
        allowed_hits = self._limit if limit is None else limit
        now = self._clock()
        hits = self._hits.get(key)
        if hits is None:
            if len(self._hits) >= self._max_keys:
                self._make_room(now)
            hits = self._hits[key] = deque()
        while hits and hits[0] <= now - self._window_s:
            hits.popleft()
        if len(hits) >= allowed_hits:
            retry = max(1, math.ceil(hits[0] + self._window_s - now))
            return RateLimitDecision(allowed=False, retry_after_s=retry)
        hits.append(now)
        return RateLimitDecision(allowed=True)

    def _make_room(self, now: float) -> None:
        """Toglie le chiavi scadute; se ancora piena, le più vecchie (memoria limitata)."""
        expired = [k for k, h in self._hits.items() if not h or h[-1] <= now - self._window_s]
        for k in expired:
            del self._hits[k]
        while len(self._hits) >= self._max_keys:
            del self._hits[next(iter(self._hits))]
