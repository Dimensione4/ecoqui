"""Servizio delle foto già ripulite (senza EXIF/GPS), referenziate da `photo_urls`."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Response

from ecoqui.adapters.inbound.http.deps import Deps, enforce_photo_limit
from ecoqui.domain.shared.errors import NotFoundError

router = APIRouter(prefix="/v1/photos", tags=["foto"])

# Solo cache del browser dell'utente: niente cache condivise (CDN, proxy) che continuerebbero
# a servire una foto dopo che la segnalazione è stata respinta o rimossa.
_CACHE = "private, max-age=3600"


@router.get(
    "/{photo_key:path}",
    dependencies=[Depends(enforce_photo_limit)],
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
