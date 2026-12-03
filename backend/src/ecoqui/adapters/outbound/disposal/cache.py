"""Cache in memoria con scadenza e dimensione massima (per non martellare servizi esterni)."""

from __future__ import annotations

import time
from collections.abc import Callable, Hashable


class TtlCache[V]:
    """Mappa limitata: le voci scadono dopo `ttl_s` e, oltre `max_entries`, esce la più vecchia.

    `get` restituisce una tupla di un elemento (`(valore,)`) se c'è, altrimenti `None`: così
    si può mettere in cache anche un risultato "vuoto" come `None`.
    """

    def __init__(
        self,
        *,
        ttl_s: float,
        max_entries: int = 512,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if ttl_s <= 0 or max_entries < 1:
            raise ValueError("ttl_s e max_entries devono essere positivi")
        self._ttl_s = ttl_s
        self._max_entries = max_entries
        self._clock = clock
        self._items: dict[Hashable, tuple[float, V]] = {}

    def get(self, key: Hashable) -> tuple[V] | None:
        entry = self._items.get(key)
        if entry is None:
            return None
        expires_at, value = entry
        if self._clock() >= expires_at:
            del self._items[key]
            return None
        return (value,)

    def put(self, key: Hashable, value: V) -> None:
        now = self._clock()
        self._items.pop(key, None)
        for stale in [k for k, (expires_at, _) in self._items.items() if now >= expires_at]:
            del self._items[stale]
        while len(self._items) >= self._max_entries:
            del self._items[next(iter(self._items))]  # la più vecchia: i dict mantengono l'ordine
        self._items[key] = (now + self._ttl_s, value)

    def __len__(self) -> int:
        return len(self._items)
