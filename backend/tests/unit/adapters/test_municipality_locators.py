"""Comune di un punto: rettangoli locali e catena con ripiego."""

import asyncio

from ecoqui.adapters.outbound.municipality import (
    BARIANO,
    AreaMunicipalityLocator,
    ChainedMunicipalityLocator,
)
from ecoqui.domain.disposal.centres import Municipality
from ecoqui.domain.geo.point import GeoPoint

CENTRO_BARIANO = GeoPoint(45.5170, 9.7000)
LONTANO = GeoPoint(45.6983, 9.6773)  # Bergamo


def run(coro):
    return asyncio.run(coro)


class Stub:
    def __init__(self, result: Municipality | None) -> None:
        self.result, self.calls = result, 0

    async def locate(self, point: GeoPoint) -> Municipality | None:
        self.calls += 1
        return self.result


def test_area_locator_returns_code_and_name_inside_the_rectangle():
    locator = AreaMunicipalityLocator([BARIANO])
    assert run(locator.locate(CENTRO_BARIANO)) == Municipality(code="016018", name="Bariano")
    assert run(locator.locate(LONTANO)) is None


def test_area_locator_prefers_the_smallest_rectangle():
    from ecoqui.adapters.outbound.municipality import MunicipalityArea

    big = MunicipalityArea("016100", "Grande", 45.0, 9.0, 46.0, 10.0)
    assert run(AreaMunicipalityLocator([big, BARIANO]).locate(CENTRO_BARIANO)).name == "Bariano"


def test_chain_uses_the_first_answer_and_falls_back_when_missing():
    found = Municipality(code="016018", name="Bariano")
    first, second = Stub(None), Stub(found)
    assert run(ChainedMunicipalityLocator([first, second]).locate(CENTRO_BARIANO)) == found
    assert (first.calls, second.calls) == (1, 1)

    primary = Stub(Municipality(code="016024", name="Treviglio"))
    fallback = Stub(found)
    result = run(ChainedMunicipalityLocator([primary, fallback]).locate(CENTRO_BARIANO))
    assert result is not None and result.name == "Treviglio"
    assert fallback.calls == 0


def test_chain_without_answers_returns_none():
    assert run(ChainedMunicipalityLocator([Stub(None)]).locate(LONTANO)) is None
