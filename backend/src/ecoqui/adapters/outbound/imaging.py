"""Pulizia delle immagini ricevute: unica porta d'ingresso per i byte inviati dagli utenti.

Qualunque foto passa da qui prima di essere salvata o mandata a un servizio esterno:
  1. si controlla la dimensione e il tipo dai *magic bytes* (l'estensione non conta);
  2. si apre con Pillow limitando i pixel (difesa da decompression bomb);
  3. si applica l'orientamento EXIF e poi si ricostruisce l'immagine dai soli pixel, così
     EXIF, GPS, XMP, miniature e profili ICC non possono sopravvivere;
  4. si ridimensiona e si ricodifica in WebP.

Pillow è importato in modo pigro: i moduli che usano solo `sniff_format` restano leggeri.
"""

from __future__ import annotations

import asyncio
import io
import logging
import weakref
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from enum import StrEnum
from typing import TYPE_CHECKING

from ecoqui.domain.shared.errors import DomainValidationError

if TYPE_CHECKING:
    from PIL import Image

logger = logging.getLogger(__name__)

MAX_PIXELS = 24_000_000  # ~6000x4000 (24 Mpx): oltre, è un abuso o una decompression bomb
MAX_CONCURRENT_SANITIZATIONS = 2  # la decodifica costa CPU e RAM: poche alla volta
MAX_SIDE_PX = 2048
WEBP_QUALITY = 82
WEBP_CONTENT_TYPE = "image/webp"

_HEIC_BRANDS = frozenset({b"heic", b"heix", b"hevc", b"hevx", b"heim", b"heis", b"mif1", b"msf1"})


class ImageFormat(StrEnum):
    JPEG = "jpeg"
    PNG = "png"
    WEBP = "webp"
    HEIC = "heic"


# Nome del formato come lo riporta Pillow dopo l'apertura.
_PILLOW_NAME = {
    ImageFormat.JPEG: "JPEG",
    ImageFormat.PNG: "PNG",
    ImageFormat.WEBP: "WEBP",
    ImageFormat.HEIC: "HEIF",
}

# Un semaforo per event loop (creato al primo uso): un semaforo globale legato a un loop
# diverso solleverebbe errori, ad esempio nei test che usano più loop.
_slots: weakref.WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore] = (
    weakref.WeakKeyDictionary()
)

_heic_checked = False
_heic_supported = False


@dataclass(frozen=True, slots=True)
class CleanImage:
    data: bytes
    width: int
    height: int
    content_type: str = WEBP_CONTENT_TYPE


def sniff_format(data: bytes) -> ImageFormat | None:
    """Riconosce il formato dai primi byte. None se non è un'immagine ammessa."""
    if data.startswith(b"\xff\xd8\xff"):
        return ImageFormat.JPEG
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ImageFormat.PNG
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ImageFormat.WEBP
    if data[4:8] == b"ftyp" and data[8:12] in _HEIC_BRANDS:
        return ImageFormat.HEIC
    return None


@asynccontextmanager
async def sanitization_slot() -> AsyncIterator[None]:
    """Limita le sanificazioni contemporanee (tipicamente da eseguire in un thread)."""
    loop = asyncio.get_running_loop()
    semaphore = _slots.get(loop)
    if semaphore is None:
        semaphore = _slots[loop] = asyncio.Semaphore(MAX_CONCURRENT_SANITIZATIONS)
    async with semaphore:
        yield


async def sanitize_image_async(
    data: bytes, *, max_bytes: int, max_side: int = MAX_SIDE_PX, quality: int = WEBP_QUALITY
) -> CleanImage:
    """`sanitize_image` fuori dall'event loop e con concorrenza limitata."""
    async with sanitization_slot():
        return await asyncio.to_thread(
            sanitize_image, data, max_bytes=max_bytes, max_side=max_side, quality=quality
        )


def heic_supported() -> bool:
    """True se è installato `pillow-heif` (extra opzionale `heic`)."""
    global _heic_checked, _heic_supported  # noqa: PLW0603 - cache di un controllo una tantum
    if not _heic_checked:
        _heic_checked = True
        try:
            import pillow_heif  # type: ignore[import-not-found,unused-ignore]  # noqa: PLC0415

            pillow_heif.register_heif_opener()
            _heic_supported = True
        except ImportError:
            _heic_supported = False
    return _heic_supported


def sanitize_image(
    data: bytes,
    *,
    max_bytes: int,
    max_side: int = MAX_SIDE_PX,
    quality: int = WEBP_QUALITY,
) -> CleanImage:
    """Valida e ripulisce `data`; solleva `DomainValidationError` se non è accettabile."""
    if not data:
        raise DomainValidationError("File vuoto", code="photo.invalid")
    if len(data) > max_bytes:
        raise DomainValidationError(
            f"Foto troppo grande (massimo {max_bytes // (1024 * 1024)} MB)",
            code="photo.too_large",
        )
    detected = sniff_format(data)
    if detected is None:
        raise DomainValidationError(
            "Formato non supportato: servono JPEG, PNG o WebP", code="photo.unsupported_format"
        )
    if detected is ImageFormat.HEIC and not heic_supported():
        raise DomainValidationError(
            "Le foto HEIC non sono supportate da questo server", code="photo.unsupported_format"
        )

    from PIL import Image, ImageOps  # noqa: PLC0415

    Image.MAX_IMAGE_PIXELS = MAX_PIXELS  # limite globale di Pillow, oltre al controllo qui sotto
    allowed = [
        _PILLOW_NAME[fmt] for fmt in ImageFormat if fmt is not ImageFormat.HEIC or heic_supported()
    ]

    try:
        with Image.open(io.BytesIO(data), formats=allowed) as opened:
            if opened.format != _PILLOW_NAME[detected]:
                raise DomainValidationError("Contenuto non coerente", code="photo.invalid")
            if opened.width * opened.height > MAX_PIXELS:
                raise DomainValidationError("Immagine troppo grande", code="photo.too_large")
            if opened.format == "JPEG":
                # Il decoder JPEG scala 1/2, 1/4, 1/8 mentre decodifica: molta meno RAM.
                opened.draft("RGB", (max_side, max_side))
            opened.load()
            rgb = _flatten_to_rgb(ImageOps.exif_transpose(opened))
            # Prima si riduce, poi si ricostruisce: la copia dei pixel costa meno.
            rgb.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
            # Nuova immagine dai soli pixel: `info` (EXIF, GPS, ICC, XMP...) non viene copiato.
            clean = Image.frombytes("RGB", rgb.size, rgb.tobytes())
        out = io.BytesIO()
        clean.save(out, format="WEBP", quality=quality, method=4)
    except DomainValidationError:
        raise
    except Image.DecompressionBombError as exc:  # oltre il doppio del limite: Pillow rifiuta da sé
        raise DomainValidationError("Immagine troppo grande", code="photo.too_large") from exc
    except Exception as exc:  # qualunque errore del decoder = file non valido o malevolo
        logger.info("Immagine rifiutata: %s", type(exc).__name__)
        raise DomainValidationError(
            "Immagine non valida o danneggiata", code="photo.invalid"
        ) from exc

    return CleanImage(data=out.getvalue(), width=clean.width, height=clean.height)


def _flatten_to_rgb(image: Image.Image) -> Image.Image:
    """Converte in RGB; la trasparenza viene composta su bianco (non su nero)."""
    from PIL import Image  # noqa: PLC0415

    if image.mode in ("RGBA", "LA") or "transparency" in image.info:
        rgba = image.convert("RGBA")
        background = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        return Image.alpha_composite(background, rgba).convert("RGB")
    return image.convert("RGB")
