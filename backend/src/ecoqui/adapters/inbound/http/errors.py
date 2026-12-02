"""Traduzione degli errori in risposte HTTP uniformi: `{"error": {"code", "message"}}`.

Nessuno stack trace e nessun dettaglio interno escono mai dall'API.
"""

from __future__ import annotations

import logging
from collections.abc import Mapping
from http import HTTPStatus

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from ecoqui.application.ports import ConcurrencyError
from ecoqui.domain.shared.errors import (
    DomainError,
    DomainRuleViolation,
    DomainValidationError,
    NotFoundError,
)

logger = logging.getLogger(__name__)

_HTTP_MESSAGES = {
    404: "Risorsa non trovata",
    405: "Metodo non consentito",
    413: "Richiesta troppo grande",
    429: "Troppe richieste, riprova tra poco",
}


def _phrase(status_code: int) -> str:
    try:
        return HTTPStatus(status_code).phrase
    except ValueError:
        return "Errore"


# Regole di dominio che sono un divieto di accesso (403) e non un conflitto di stato (409).
_FORBIDDEN_CODES = frozenset({"report.other_municipality"})


class ApiError(Exception):
    """Errore HTTP esplicito sollevato dall'adapter (401, 413, 429...)."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.headers = dict(headers or {})


def error_response(
    status_code: int, code: str, message: str, headers: Mapping[str, str] | None = None
) -> JSONResponse:
    return JSONResponse(
        {"error": {"code": code, "message": message}},
        status_code=status_code,
        headers=dict(headers or {}),
    )


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(_: Request, exc: ApiError) -> JSONResponse:
        return error_response(exc.status_code, exc.code, exc.message, exc.headers)

    @app.exception_handler(DomainValidationError)
    async def _validation(_: Request, exc: DomainValidationError) -> JSONResponse:
        return error_response(422, exc.code, str(exc))

    @app.exception_handler(DomainRuleViolation)
    async def _rule(_: Request, exc: DomainRuleViolation) -> JSONResponse:
        status = 403 if exc.code in _FORBIDDEN_CODES else 409
        return error_response(status, exc.code, str(exc))

    @app.exception_handler(NotFoundError)
    async def _not_found(_: Request, exc: NotFoundError) -> JSONResponse:
        return error_response(404, exc.code, str(exc))

    @app.exception_handler(DomainError)
    async def _other_domain(_: Request, exc: DomainError) -> JSONResponse:
        logger.warning("Errore di dominio non mappato: %s", type(exc).__name__)
        return error_response(400, exc.code, str(exc))

    @app.exception_handler(ConcurrencyError)
    async def _concurrency(_: Request, __: ConcurrencyError) -> JSONResponse:
        return error_response(
            409,
            "report.concurrency",
            "La segnalazione è stata modificata nel frattempo: ricarica e riprova",
        )

    @app.exception_handler(RequestValidationError)
    async def _request_validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        # Solo i nomi dei campi: mai il valore ricevuto.
        fields = sorted({str(err["loc"][-1]) for err in exc.errors() if err.get("loc")})
        detail = f": {', '.join(fields)}" if fields else ""
        return error_response(422, "request.invalid", f"Richiesta non valida{detail}")

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        message = _HTTP_MESSAGES.get(exc.status_code) or _phrase(exc.status_code)
        return error_response(exc.status_code, f"http.{exc.status_code}", message, exc.headers)

    @app.exception_handler(Exception)
    async def _unexpected(_: Request, exc: Exception) -> JSONResponse:
        logger.error("Errore non gestito", exc_info=exc)
        return error_response(500, "internal_error", "Errore interno")
