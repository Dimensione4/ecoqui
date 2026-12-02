"""La guida allo smaltimento: dove va portato quello che ho trovato?

Regola d'oro: per i rifiuti pericolosi il cittadino NON deve mai toccare nulla.
"""

import pytest

from ecoqui.domain.disposal.guide import DisposalDestination, advise
from ecoqui.domain.reports.waste import Packaging, Volume, WasteCategory


def test_bagged_plastic_small_goes_to_door_to_door_collection():
    advice = advise(WasteCategory.PLASTIC, Volume.SMALL, Packaging.BAGGED)
    assert advice.destination is DisposalDestination.DOOR_TO_DOOR
    assert advice.citizen_can_handle is True


def test_bulky_items_go_to_collection_centre_or_booked_pickup():
    advice = advise(WasteCategory.BULKY, Volume.LARGE, Packaging.LOOSE)
    assert advice.destination is DisposalDestination.BOOKED_PICKUP
    assert advice.citizen_can_handle is False


def test_electronics_always_go_to_collection_centre():
    advice = advise(WasteCategory.WEEE, Volume.SMALL, Packaging.LOOSE)
    assert advice.destination is DisposalDestination.COLLECTION_CENTRE


@pytest.mark.parametrize("volume", list(Volume))
@pytest.mark.parametrize("packaging", list(Packaging))
def test_hazardous_waste_is_never_handled_by_citizens(volume, packaging):
    advice = advise(WasteCategory.HAZARDOUS, volume, packaging)
    assert advice.destination is DisposalDestination.DO_NOT_TOUCH
    assert advice.citizen_can_handle is False
    assert "safety.do_not_touch" in advice.safety_notes


def test_very_large_dumps_are_always_for_the_municipality():
    advice = advise(WasteCategory.MIXED, Volume.VERY_LARGE, Packaging.LOOSE)
    assert advice.destination is DisposalDestination.MUNICIPALITY
    assert advice.citizen_can_handle is False


def test_every_category_has_an_advice():
    for category in WasteCategory:
        advice = advise(category, Volume.SMALL, Packaging.BAGGED)
        assert advice.i18n_key.startswith("disposal.")
