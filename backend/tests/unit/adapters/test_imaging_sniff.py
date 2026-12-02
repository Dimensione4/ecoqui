import pytest

from ecoqui.adapters.outbound.imaging import ImageFormat, sanitize_image, sniff_format
from ecoqui.domain.shared.errors import DomainValidationError


@pytest.mark.parametrize(
    ("data", "expected"),
    [
        (b"\xff\xd8\xff\xe0" + b"0" * 20, ImageFormat.JPEG),
        (b"\x89PNG\r\n\x1a\n" + b"0" * 20, ImageFormat.PNG),
        (b"RIFF\x10\x00\x00\x00WEBPVP8 ", ImageFormat.WEBP),
        (b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00", ImageFormat.HEIC),
        (b"\x00\x00\x00\x18ftypmif1\x00\x00\x00\x00", ImageFormat.HEIC),
        (b"GIF89a" + b"0" * 20, None),
        (b"<svg xmlns='http://www.w3.org/2000/svg'/>", None),
        (b"%PDF-1.7", None),
        (b"", None),
    ],
)
def test_sniff_uses_magic_bytes_only(data, expected):
    assert sniff_format(data) is expected


def test_sanitize_rejects_before_touching_pillow():
    # Questi controlli avvengono prima dell'import di Pillow: funzionano anche senza.
    with pytest.raises(DomainValidationError) as empty:
        sanitize_image(b"", max_bytes=10)
    assert empty.value.code == "photo.invalid"

    with pytest.raises(DomainValidationError) as big:
        sanitize_image(b"\xff\xd8\xff" + b"0" * 100, max_bytes=10)
    assert big.value.code == "photo.too_large"

    with pytest.raises(DomainValidationError) as text:
        sanitize_image(b"questo non e' un'immagine.jpg", max_bytes=1000)
    assert text.value.code == "photo.unsupported_format"
