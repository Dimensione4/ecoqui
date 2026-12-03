import pytest

from ecoqui.adapters.outbound.disposal.cache import TtlCache


class Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def test_entries_expire_after_the_ttl():
    clock = Clock()
    cache: TtlCache[str] = TtlCache(ttl_s=60, clock=clock)
    cache.put("k", "v")
    assert cache.get("k") == ("v",)
    clock.now += 59
    assert cache.get("k") == ("v",)
    clock.now += 1
    assert cache.get("k") is None
    assert len(cache) == 0


def test_none_can_be_cached_as_a_value():
    cache: TtlCache[None] = TtlCache(ttl_s=60)
    assert cache.get("k") is None
    cache.put("k", None)
    assert cache.get("k") == (None,)


def test_oldest_entry_is_evicted_when_full():
    cache: TtlCache[int] = TtlCache(ttl_s=60, max_entries=2)
    for i in range(3):
        cache.put(i, i)
    assert len(cache) == 2
    assert cache.get(0) is None
    assert cache.get(1) == (1,)
    assert cache.get(2) == (2,)


def test_expired_entries_are_purged_before_evicting_live_ones():
    clock = Clock()
    cache: TtlCache[int] = TtlCache(ttl_s=10, max_entries=2, clock=clock)
    cache.put("old", 1)
    clock.now += 5
    cache.put("live", 2)
    clock.now += 6  # "old" è scaduta, "live" no
    cache.put("new", 3)
    assert cache.get("live") == (2,)
    assert cache.get("new") == (3,)


def test_overwriting_a_key_refreshes_it():
    cache: TtlCache[int] = TtlCache(ttl_s=60, max_entries=2)
    cache.put("a", 1)
    cache.put("b", 2)
    cache.put("a", 3)
    cache.put("c", 4)  # esce "b", la più vecchia
    assert cache.get("a") == (3,)
    assert cache.get("b") is None


@pytest.mark.parametrize("kwargs", [{"ttl_s": 0}, {"ttl_s": 1, "max_entries": 0}])
def test_invalid_limits_are_rejected(kwargs):
    with pytest.raises(ValueError, match="positivi"):
        TtlCache(**kwargs)
