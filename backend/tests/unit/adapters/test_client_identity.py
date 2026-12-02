import pytest

from ecoqui.adapters.inbound.http.rate_limit import client_identity


@pytest.mark.parametrize(
    ("host", "expected"),
    [
        ("203.0.113.7", "ip:203.0.113.7"),
        ("2001:db8:abcd:12:1:2:3:4", "ip:2001:db8:abcd:12::/64"),
        ("2001:db8:abcd:12:ffff:ffff:ffff:ffff", "ip:2001:db8:abcd:12::/64"),
        ("::ffff:203.0.113.7", "ip:203.0.113.7"),  # IPv4 mappato: stesso client dell'IPv4
        ("testclient", "ip:testclient"),
        ("", "ip:unknown"),
        (None, "ip:unknown"),
    ],
)
def test_identity(host, expected):
    assert client_identity(host) == expected


def test_whole_ipv6_64_shares_one_identity_but_neighbouring_64s_do_not():
    a = client_identity("2001:db8:1:1::1")
    b = client_identity("2001:db8:1:1:aaaa::2")
    c = client_identity("2001:db8:1:2::1")
    assert a == b
    assert a != c
