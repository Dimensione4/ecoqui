"""Servizio delle foto già ripulite (senza EXIF/GPS), referenziate da `photo_urls`."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Path, Response

from ecoqui.adapters.inbound.http.deps import Deps
from ecoqui.domain.shared.errors import NotFoundError

router = APIRouter(prefix="/v1/photos", tags=["foto"])

# Le chiavi sono UUID non indovinabili e il contenuto non cambia mai: cache aggressiva.
_CACHE = "public, max-age=31536000, immutable"


@router.get(
    "/{photo_key:path}",
    response_class=Response,
    responses={200: {"content": {"image/webp": {}}}},
)
async def get_photo(
    photo_key: Annotated[str, Path(min_length=1, max_length=200)], deps: Deps
) -> Response:
    try:
        data = await deps.photos.read(photo_key)
    except KeyError as exc:  # fake in memoria
        raise NotFoundError("Foto non trovata", code="photo.not_found") from exc
    # Content-Type fisso: lo storage ricodifica sempre in WebP.
    return Response(content=data, media_type="image/webp", headers={"Cache-Control": _CACHE})
