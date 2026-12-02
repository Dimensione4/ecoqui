import asyncio

from ecoqui.adapters.inbound.http.rate_limit import InMemoryRateLimiter


class Clock:
    def __init__(self) -> None:
        self.t = 1000.0

    def __call__(self) -> float:
        return self.t


def run(coro):
    return asyncio.run(coro)


def test_blocks_after_limit_and_reports_retry_after():
    clock = Clock()
    limiter = InMemoryRateLimiter(limit=2, window_s=60, clock=clock)

    assert run(limiter.check("k")).allowed
    clock.t += 10
    assert run(limiter.check("k")).allowed
    clock.t += 10
    denied = run(limiter.check("k"))

    assert not denied.allowed
    assert denied.retry_after_s == 40  # la prima richiesta esce dalla finestra tra 40 s


def test_window_slides_and_frees_slots():
    clock = Clock()
    limiter = InMemoryRateLimiter(limit=1, window_s=60, clock=clock)
    assert run(limiter.check("k")).allowed
    assert not run(limiter.check("k")).allowed
    clock.t += 61
    assert run(limiter.check("k")).allowed


def test_keys_are_independent_and_limit_can_be_overridden():
    limiter = InMemoryRateLimiter(limit=1, clock=Clock())
    assert run(limiter.check("a")).allowed
    assert run(limiter.check("b")).allowed
    assert run(limiter.check("c", limit=3)).allowed
    assert run(limiter.check("c", limit=3)).allowed
    assert run(limiter.check("c", limit=3)).allowed
    assert not run(limiter.check("c", limit=3)).allowed


def test_memory_is_bounded():
    clock = Clock()
    limiter = InMemoryRateLimiter(limit=5, clock=clock, max_keys=100)
    for i in range(1000):
        assert run(limiter.check(f"k{i}")).allowed
    assert len(limiter._hits) <= 100
