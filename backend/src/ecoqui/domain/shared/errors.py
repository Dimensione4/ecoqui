"""Errori del dominio. Gli adapter li traducono (es. HTTP 422 / 409)."""


class DomainError(Exception):
    """Radice di tutti gli errori di dominio."""

    code: str = "domain.error"

    def __init__(self, message: str, *, code: str | None = None) -> None:
        super().__init__(message)
        if code is not None:
            self.code = code


class DomainValidationError(DomainError):
    """Un valore non rispetta le invarianti (dato non valido)."""

    code = "domain.invalid"


class DomainRuleViolation(DomainError):
    """Un'operazione valida nel formato ma vietata dalle regole di business."""

    code = "domain.rule_violation"


class NotFoundError(DomainError):
    code = "domain.not_found"
