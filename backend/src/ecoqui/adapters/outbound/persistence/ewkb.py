"""Lettura di un punto da (E)WKB, senza dipendenze (niente shapely).

PostGIS restituisce i punti come EWKB: byte order (1), tipo (4), [SRID (4)], X (8), Y (8).
"""

from __future__ import annotations

import struct

_WKB_POINT = 1
_EWKB_SRID_FLAG = 0x20000000
_EWKB_Z_FLAG = 0x80000000
_EWKB_M_FLAG = 0x40000000


def parse_point(data: bytes | memoryview | str) -> tuple[float, float]:
    """Restituisce `(lon, lat)` di un punto 2D. `str` è interpretato come esadecimale."""
    raw = bytes.fromhex(data) if isinstance(data, str) else bytes(data)
    if len(raw) < 21:
        raise ValueError("WKB troppo corto per un punto")
    endian = {1: "<", 0: ">"}.get(raw[0])
    if endian is None:
        raise ValueError("Byte order WKB non valido")
    (geom_type,) = struct.unpack_from(f"{endian}I", raw, 1)
    if geom_type & (_EWKB_Z_FLAG | _EWKB_M_FLAG):
        raise ValueError("Sono attesi punti 2D")
    offset = 5
    if geom_type & _EWKB_SRID_FLAG:
        offset += 4
    if geom_type & 0xFF != _WKB_POINT and geom_type & 0x0FFFFFFF != _WKB_POINT:
        raise ValueError("La geometria non è un punto")
    lon, lat = struct.unpack_from(f"{endian}dd", raw, offset)
    return lon, lat
