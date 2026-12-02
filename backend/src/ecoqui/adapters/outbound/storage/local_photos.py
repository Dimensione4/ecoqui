"""Archiviazione delle foto su filesystem locale, con pulizia obbligatoria dei metadati."""

from __future__ import annotations

import asyncio
import logging
import os
import re
import uuid
from pathlib import Path

from ecoqui.adapters.outbound.imaging import MAX_SIDE_PX, sanitize_image_async
from ecoqui.application.ports import StoredPhoto
from ecoqui.domain.shared.errors import NotFoundError

logger = logging.getLogger(__name__)

FILE_MODE = 0o640
DIR_MODE = 0o750
# L'unico formato di chiave che esiste: 32 esadecimali + .webp. Tutto il resto è rifiutato.
_KEY_RE = re.compile(r"^[0-9a-f]{32}\.webp$")


class LocalPhotoStorage:
    """Salva le foto come WebP ripulito in `root`.

    Il nome del file è un UUID4 generato qui: nessun input dell'utente (nome file, owner)
    finisce mai in un percorso.
    """

    def __init__(
        self, root: Path, *, max_bytes: int = 8 * 1024 * 1024, max_side: int = MAX_SIDE_PX
    ) -> None:
        self._max_bytes = max_bytes
        self._max_side = max_side
        root.mkdir(mode=DIR_MODE, parents=True, exist_ok=True)
        self._root = root.resolve()

    async def store(self, *, owner_id: str, data: bytes) -> StoredPhoto:
        # `owner_id` fa parte della porta ma non serve a costruire il percorso (vedi sopra).
        clean = await sanitize_image_async(data, max_bytes=self._max_bytes, max_side=self._max_side)
        key = f"{uuid.uuid4().hex}.webp"
        await asyncio.to_thread(self._write, self._path_for(key), clean.data)
        return StoredPhoto(
            key=key, content_type=clean.content_type, width=clean.width, height=clean.height
        )

    async def read(self, key: str) -> bytes:
        path = self._path_for(key)
        try:
            return await asyncio.to_thread(self._read, path)
        except FileNotFoundError as exc:
            raise NotFoundError("Foto non trovata", code="photo.not_found") from exc

    async def delete(self, key: str) -> None:
        """Elimina una foto. Idempotente; stesse protezioni di `read` (chiave, parent, symlink)."""
        try:
            path = self._path_for(key)
        except NotFoundError:
            logger.warning("delete: chiave foto non valida ignorata")
            return
        # `unlink` su un link simbolico toglie il link, mai il file puntato.
        await asyncio.to_thread(path.unlink, missing_ok=True)

    # ── interni ────────────────────────────────────────────────────────────
    def _path_for(self, key: str) -> Path:
        """Percorso del file per `key`; rifiuta qualsiasi chiave che non sia un nostro UUID."""
        if not _KEY_RE.fullmatch(key):
            raise NotFoundError("Foto non trovata", code="photo.not_found")
        path = self._root / key
        # Cintura e bretelle: anche con un link simbolico il file deve restare dentro `root`.
        if path.resolve().parent != self._root:
            raise NotFoundError("Foto non trovata", code="photo.not_found")
        return path

    def _write(self, path: Path, data: bytes) -> None:
        tmp = path.with_name(path.name + ".tmp")
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0)
        fd = os.open(tmp, flags, FILE_MODE)
        try:
            os.fchmod(fd, FILE_MODE)  # indipendente dalla umask
            with os.fdopen(fd, "wb") as handle:
                handle.write(data)
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise
        tmp.replace(path)

    def _read(self, path: Path) -> bytes:
        fd = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
        with os.fdopen(fd, "rb") as handle:
            return handle.read()
