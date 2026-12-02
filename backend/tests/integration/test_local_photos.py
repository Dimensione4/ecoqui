"""LocalPhotoStorage con Pillow vero: metadati rimossi, input ostile rifiutato."""

from __future__ import annotations

import io
import os
import stat
import struct

import pytest

pytest.importorskip("PIL")

from PIL import Image

from ecoqui.adapters.outbound.storage.local_photos import LocalPhotoStorage
from ecoqui.domain.shared.errors import DomainValidationError, NotFoundError

pytestmark = pytest.mark.integration


def exif_with_gps_and_rotation() -> bytes:
    """EXIF minimo scritto a mano: Make="ACME", Orientation=6 e un blocco GPS (45°N, 9°E)."""
    ifd0_size = 2 + 3 * 12 + 4
    make_off = 8 + ifd0_size
    gps_off = make_off + 6  # "ACME\0" + padding a 6
    gps_size = 2 + 4 * 12 + 4
    lat_off = gps_off + gps_size
    lon_off = lat_off + 24

    def entry(tag: int, typ: int, count: int, value: bytes) -> bytes:
        return struct.pack("<HHI", tag, typ, count) + value.ljust(4, b"\0")

    ifd0 = struct.pack("<H", 3)
    ifd0 += entry(0x010F, 2, 5, struct.pack("<I", make_off))  # Make
    ifd0 += entry(0x0112, 3, 1, struct.pack("<H", 6))  # Orientation: ruotata di 90°
    ifd0 += entry(0x8825, 4, 1, struct.pack("<I", gps_off)) + struct.pack("<I", 0)  # puntatore GPS
    gps = struct.pack("<H", 4)
    gps += entry(1, 2, 2, b"N\0") + entry(2, 5, 3, struct.pack("<I", lat_off))
    gps += entry(3, 2, 2, b"E\0") + entry(4, 5, 3, struct.pack("<I", lon_off))
    gps += struct.pack("<I", 0)
    rationals = lambda deg: struct.pack("<6I", deg, 1, 30, 1, 0, 1)  # noqa: E731
    tiff = b"II*\0" + struct.pack("<I", 8) + ifd0 + b"ACME\0\0" + gps + rationals(45) + rationals(9)
    return b"Exif\0\0" + tiff


def make_image(fmt: str, size=(40, 20), mode="RGB", color=(200, 30, 30), **save) -> bytes:
    buffer = io.BytesIO()
    Image.new(mode, size, color).save(buffer, format=fmt, **save)
    return buffer.getvalue()


@pytest.fixture
def storage(tmp_path):
    return LocalPhotoStorage(tmp_path / "photos", max_bytes=2 * 1024 * 1024)


async def test_exif_gps_is_stripped_and_orientation_applied(storage, tmp_path):
    source = make_image("JPEG", exif=exif_with_gps_and_rotation())
    assert b"ACME" in source  # precondizione: l'originale contiene davvero i metadati
    with Image.open(io.BytesIO(source)) as original:
        assert original.getexif().get_ifd(0x8825), "il GPS dell'originale non è stato scritto"

    stored = await storage.store(owner_id="u-1", data=source)

    raw = await storage.read(stored.key)
    assert stored.content_type == "image/webp"
    assert raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"
    for marker in (b"ACME", b"EXIF", b"Exif", b"XMP ", b"ICCP"):
        assert marker not in raw
    with Image.open(io.BytesIO(raw)) as out:
        assert out.format == "WEBP"
        assert len(out.getexif()) == 0
        assert not {"exif", "icc_profile", "xmp"} & set(out.info)
        assert out.size == (20, 40)  # Orientation=6: 40x20 -> 20x40
    assert (stored.width, stored.height) == (20, 40)


async def test_large_images_are_downscaled_to_2048(storage):
    stored = await storage.store(owner_id="u", data=make_image("PNG", size=(3000, 1000)))
    assert (stored.width, stored.height) == (2048, 683)
    small = await storage.store(owner_id="u", data=make_image("PNG", size=(100, 50)))
    assert (small.width, small.height) == (100, 50)  # mai ingrandite


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
async def test_supported_formats_are_all_converted_to_webp(storage, fmt):
    stored = await storage.store(owner_id="u", data=make_image(fmt))
    assert stored.key.endswith(".webp")


async def test_type_comes_from_magic_bytes_not_from_extension_or_declared_type(storage):
    # Il chiamante non passa nemmeno un nome file: conta solo il contenuto.
    assert await storage.store(owner_id="u", data=make_image("PNG"))
    payloads = (b"<?php system($_GET['c']); ?>", b"<svg onload=alert(1)/>", b"GIF89a", b"%PDF-1.4")
    for payload in payloads:
        with pytest.raises(DomainValidationError) as err:
            await storage.store(owner_id="u", data=payload)
        assert err.value.code == "photo.unsupported_format"


async def test_corrupt_image_with_valid_header_is_rejected(storage):
    broken = make_image("JPEG")[:60]
    with pytest.raises(DomainValidationError) as err:
        await storage.store(owner_id="u", data=broken)
    assert err.value.code == "photo.invalid"


async def test_magic_bytes_polyglot_is_rejected(storage):
    # Header JPEG ma contenuto PNG: formato dichiarato e reale non coincidono.
    polyglot = b"\xff\xd8\xff" + make_image("PNG")
    with pytest.raises(DomainValidationError):
        await storage.store(owner_id="u", data=polyglot)


async def test_size_limit(tmp_path):
    small = LocalPhotoStorage(tmp_path, max_bytes=1000)
    ok = make_image("PNG", size=(16, 16))
    assert len(ok) < 1000
    assert await small.store(owner_id="u", data=ok)

    with pytest.raises(DomainValidationError) as err:
        await small.store(owner_id="u", data=b"\xff\xd8\xff" + b"0" * 1500)
    assert err.value.code == "photo.too_large"


@pytest.mark.filterwarnings("ignore::PIL.Image.DecompressionBombWarning")
async def test_decompression_bomb_is_rejected_without_decoding(storage):
    bomb = make_image("PNG", size=(7000, 7000), mode="L", color=0)  # ~49 Mpx, pochi KB
    assert len(bomb) < 2 * 1024 * 1024
    with pytest.raises(DomainValidationError) as err:
        await storage.store(owner_id="u", data=bomb)
    assert err.value.code == "photo.too_large"


async def test_transparency_is_flattened_on_white(storage):
    data = make_image("PNG", size=(8, 8), mode="RGBA", color=(0, 0, 0, 0))
    stored = await storage.store(owner_id="u", data=data)
    with Image.open(io.BytesIO(await storage.read(stored.key))) as out:
        r, g, b = out.convert("RGB").getpixel((4, 4))
        assert min(r, g, b) > 245


async def test_names_are_uuid_and_files_stay_inside_root_with_0640(storage, tmp_path):
    stored = await storage.store(owner_id="../../../etc/evil", data=make_image("PNG"))

    assert len(stored.key) == 32 + len(".webp") and "/" not in stored.key
    files = list((tmp_path / "photos").iterdir())
    assert [f.name for f in files] == [stored.key]
    assert stat.S_IMODE(files[0].stat().st_mode) == 0o640
    assert not (tmp_path / "etc").exists()


async def test_two_uploads_never_collide(storage):
    data = make_image("PNG")
    a = await storage.store(owner_id="u", data=data)
    b = await storage.store(owner_id="u", data=data)
    assert a.key != b.key


@pytest.mark.parametrize(
    "key",
    [
        "../../etc/passwd",
        "..",
        "/etc/passwd",
        "..%2f..%2fetc%2fpasswd",
        "a" * 32 + ".webp/../../x",
        "A" * 32 + ".webp",  # maiuscole: non è una nostra chiave
        "0" * 32 + ".webp\0.png",
        "0" * 32 + ".png",
        "",
        "photos/0123.webp",
    ],
)
async def test_read_rejects_path_traversal_and_foreign_keys(storage, key):
    with pytest.raises(NotFoundError):
        await storage.read(key)


async def test_read_missing_valid_key_is_not_found(storage):
    with pytest.raises(NotFoundError):
        await storage.read("0" * 32 + ".webp")


@pytest.mark.skipif(not hasattr(os, "symlink"), reason="symlink non disponibili")
async def test_read_refuses_symlinks_pointing_outside_root(storage, tmp_path):
    secret = tmp_path / "secret.txt"
    secret.write_text("riservato")
    key = "1" * 32 + ".webp"
    os.symlink(secret, tmp_path / "photos" / key)

    with pytest.raises(NotFoundError):
        await storage.read(key)


# ── delete ─────────────────────────────────────────────────────────────────
async def test_delete_removes_the_file_and_is_idempotent(storage, tmp_path):
    stored = await storage.store(owner_id="u", data=make_image("PNG"))
    assert (tmp_path / "photos" / stored.key).exists()

    await storage.delete(stored.key)
    await storage.delete(stored.key)  # seconda volta: nessun errore

    assert not (tmp_path / "photos" / stored.key).exists()
    with pytest.raises(NotFoundError):
        await storage.read(stored.key)


@pytest.mark.parametrize("key", ["../secret.txt", "..", "/etc/passwd", "", "x.webp", "A" * 32])
async def test_delete_ignores_keys_that_are_not_ours(storage, tmp_path, key):
    secret = tmp_path / "secret.txt"
    secret.write_text("riservato")

    await storage.delete(key)  # nessuna eccezione, nessun effetto

    assert secret.read_text() == "riservato"


@pytest.mark.skipif(not hasattr(os, "symlink"), reason="symlink non disponibili")
async def test_delete_never_follows_symlinks_outside_root(storage, tmp_path):
    secret = tmp_path / "secret.txt"
    secret.write_text("riservato")
    key = "2" * 32 + ".webp"
    os.symlink(secret, tmp_path / "photos" / key)

    await storage.delete(key)

    assert secret.read_text() == "riservato"


# ── limiti di pixel, JPEG draft, concorrenza ───────────────────────────────
@pytest.mark.filterwarnings("ignore::PIL.Image.DecompressionBombWarning")
async def test_pixel_limit_is_24_megapixels(storage):
    ok = make_image("PNG", size=(5000, 4800), mode="L", color=0)  # 24,0 Mpx: al limite
    assert (await storage.store(owner_id="u", data=ok)).width == 2048

    too_big = make_image("PNG", size=(5000, 4801), mode="L", color=0)
    with pytest.raises(DomainValidationError) as err:
        await storage.store(owner_id="u", data=too_big)
    assert err.value.code == "photo.too_large"


async def test_large_jpeg_with_exif_is_downscaled_and_still_rotated(storage):
    source = make_image("JPEG", size=(4000, 2000), exif=exif_with_gps_and_rotation())

    stored = await storage.store(owner_id="u", data=source)

    assert (stored.width, stored.height) == (1024, 2048)  # ruotata (6) e ridotta a 2048 max
    raw = await storage.read(stored.key)
    with Image.open(io.BytesIO(raw)) as out:
        assert len(out.getexif()) == 0
        assert out.size == (1024, 2048)


async def test_sanitization_runs_at_most_two_at_a_time(monkeypatch):
    import asyncio
    import threading
    import time

    from ecoqui.adapters.outbound import imaging

    lock = threading.Lock()
    running = peak = 0

    def slow_sanitize(data, **_kwargs):
        nonlocal running, peak
        with lock:
            running += 1
            peak = max(peak, running)
        time.sleep(0.05)
        with lock:
            running -= 1
        return imaging.CleanImage(data=data, width=1, height=1)

    monkeypatch.setattr(imaging, "sanitize_image", slow_sanitize)

    await asyncio.gather(*(imaging.sanitize_image_async(b"x", max_bytes=10) for _ in range(8)))

    assert peak == imaging.MAX_CONCURRENT_SANITIZATIONS == 2
