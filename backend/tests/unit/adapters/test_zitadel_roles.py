import pytest

from ecoqui.adapters.inbound.http.zitadel_roles import (
    ROLES_CLAIM,
    RoleMappingError,
    actor_from_zitadel_claims,
    project_roles_claim,
)
from ecoqui.domain.reports.actor import Role


def roles(*names: str) -> dict:
    """Il formato di Zitadel: ruolo -> {orgId: dominio}."""
    return {name: {"290000000000000001": "dimensione4.zitadel.cloud"} for name in names}


def actor(claims, project_id=None):
    return actor_from_zitadel_claims(claims, subject="u-1", project_id=project_id)


def test_no_roles_means_citizen():
    for claims in ({}, {ROLES_CLAIM: {}}, {ROLES_CLAIM: roles("volunteer", "editor")}):
        result = actor(claims)
        assert result.role is Role.CITIZEN
        assert result.municipality_code is None
        assert result.user_id == "u-1"


def test_admin_role():
    result = actor({ROLES_CLAIM: roles("admin")})
    assert result.role is Role.ADMIN
    assert result.municipality_code is None


def test_municipality_role_carries_the_istat_code():
    result = actor({ROLES_CLAIM: roles("municipality.016018")})
    assert result.role is Role.MUNICIPALITY
    assert result.municipality_code == "016018"
    assert result.governs("016018") and not result.governs("016999")


def test_admin_wins_over_other_roles_even_ambiguous_or_malformed_ones():
    claims = {ROLES_CLAIM: roles("municipality.016018", "municipality.016024", "admin")}
    assert actor(claims).role is Role.ADMIN
    assert actor({ROLES_CLAIM: roles("municipality.boh", "admin")}).role is Role.ADMIN


def test_same_municipality_listed_twice_is_not_ambiguous():
    claims = {
        ROLES_CLAIM: roles("municipality.016018"),
        project_roles_claim("111"): roles("municipality.016018"),
    }
    assert actor(claims, project_id="111").municipality_code == "016018"


def test_two_different_municipalities_are_ambiguous():
    claims = {ROLES_CLAIM: roles("municipality.016018", "municipality.016024")}
    with pytest.raises(RoleMappingError) as err:
        actor(claims)
    assert err.value.code == "auth.ambiguous_roles"
    assert "più Comuni" in err.value.public_message


@pytest.mark.parametrize(
    "name",
    [
        "municipality.16018",  # 5 cifre
        "municipality.0160181",  # 7 cifre
        "municipality.01601A",
        "municipality.",
        "municipality",  # senza punto non ha il prefisso: ruolo estraneo, non errore
    ],
)
def test_malformed_municipality_roles(name):
    claims = {ROLES_CLAIM: roles(name)}
    if name == "municipality":
        assert actor(claims).role is Role.CITIZEN
        return
    with pytest.raises(RoleMappingError) as err:
        actor(claims)
    assert err.value.code == "auth.invalid_roles"
    assert "ISTAT" in err.value.public_message


def test_project_specific_claim_is_read_only_for_the_configured_project():
    claims = {project_roles_claim("111"): roles("admin")}
    assert actor(claims, project_id="111").role is Role.ADMIN
    # il ruolo di un altro progetto non vale: l'audience configurata è un'altra
    assert actor(claims, project_id="222").role is Role.CITIZEN
    assert actor(claims).role is Role.CITIZEN


def test_both_claims_are_merged():
    claims = {
        ROLES_CLAIM: roles("volunteer"),
        project_roles_claim("111"): roles("municipality.016018"),
    }
    assert actor(claims, project_id="111").municipality_code == "016018"


def test_claim_that_is_not_an_object_is_rejected():
    for bad in (["admin"], "admin", 5):
        with pytest.raises(RoleMappingError) as err:
            actor({ROLES_CLAIM: bad})
        assert err.value.code == "auth.invalid_roles"


def test_old_role_claims_are_ignored_in_oidc_mode():
    # `role` e `municipality_code` valgono solo con la chiave statica (sviluppo/test).
    result = actor({"role": "admin", "municipality_code": "016018"})
    assert result.role is Role.CITIZEN
