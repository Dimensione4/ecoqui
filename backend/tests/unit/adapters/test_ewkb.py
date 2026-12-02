import struct

import pytest

from ecoqui.adapters.outbound.persistence.ewkb import parse_point


def test_parses_ewkb_with_srid_little_endian():
    raw = struct.pack("<BIIdd", 1, 1 | 0x20000000, 4326, 9.6366, 45.5126)
    assert parse_point(raw) == (9.6366, 45.5126)


def test_parses_plain_wkb_big_endian_and_hex_and_memoryview():
    raw = struct.pack(">BIdd", 0, 1, 1.5, 2.5)
    assert parse_point(raw) == (1.5, 2.5)
    assert parse_point(raw.hex()) == (1.5, 2.5)
    assert parse_point(memoryview(raw)) == (1.5, 2.5)


def test_rejects_non_points_and_garbage():
    with pytest.raises(ValueError, match="punto"):
        parse_point(struct.pack("<BIdd", 1, 2, 1.0, 2.0))  # LINESTRING
    with pytest.raises(ValueError, match="corto"):
        parse_point(b"\x01\x01")
    with pytest.raises(ValueError, match="2D"):
        parse_point(struct.pack("<BIddd", 1, 1 | 0x80000000, 1.0, 2.0, 3.0))
