import asyncio
from datetime import UTC, datetime

import pytest

from ecoqui.application.fakes import FixedClock, InMemoryProfileRepository
from ecoqui.application.use_cases.profiles import ProfileService
from ecoqui.domain.profiles.profile import Avatar, PublicProfile
from ecoqui.domain.shared.errors import DomainValidationError


def run(coro):
    return asyncio.run(coro)


def make_service():
    repo = InMemoryProfileRepository()
    return ProfileService(profiles=repo, clock=FixedClock(datetime(2026, 12, 3, tzinfo=UTC))), repo


def test_get_returns_the_default_profile_when_none_is_saved():
    service, _ = make_service()
    assert run(service.get("u-1")) == PublicProfile("u-1")


def test_update_then_get_roundtrip_and_replacement():
    service, _ = make_service()
    run(service.update(user_id="u-1", display_name=" Mario ", avatar=Avatar.FOX))
    assert run(service.get("u-1")) == PublicProfile("u-1", "Mario", Avatar.FOX)
    run(service.update(user_id="u-1", display_name=None, avatar=Avatar.OWL))
    assert run(service.get("u-1")) == PublicProfile("u-1", None, Avatar.OWL)


def test_update_rejects_invalid_names_without_saving():
    service, repo = make_service()
    with pytest.raises(DomainValidationError):
        run(service.update(user_id="u-1", display_name="www.x.it", avatar=Avatar.FOX))
    assert repo.items == {}


def test_for_users_is_a_single_batch_lookup_and_skips_missing_ones():
    service, repo = make_service()
    run(service.update(user_id="u-1", display_name="Mario", avatar=Avatar.FOX))
    repo.lookups.clear()

    found = run(service.for_users(["u-1", "u-2", "u-1"]))

    assert list(found) == ["u-1"]
    assert len(repo.lookups) == 1


def test_for_users_with_nobody_does_not_touch_the_repository():
    service, repo = make_service()
    assert run(service.for_users([])) == {}
    assert repo.lookups == []
