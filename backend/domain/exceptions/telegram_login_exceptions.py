"""Domain errors of the in-app Telegram login. Messages never contain codes, passwords or sessions."""
from __future__ import annotations


class TelegramLoginError(Exception):
    """Base class; `code` is a stable machine-readable reason."""

    code = "telegram_login_error"

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class InvalidLoginInput(TelegramLoginError):
    code = "invalid_input"


class LoginNotFound(TelegramLoginError):
    """Unknown, expired or owned by someone else: deliberately indistinguishable."""

    code = "login_not_found"

    def __init__(self) -> None:
        super().__init__("El inicio de sesión no existe o expiró. Empezá de nuevo.")


class InvalidLoginState(TelegramLoginError):
    code = "invalid_state"


class InvalidCode(TelegramLoginError):
    code = "invalid_code"

    def __init__(self, attempts_left: int) -> None:
        super().__init__(f"El código es incorrecto. Te quedan {attempts_left} intentos.")
        self.attempts_left = attempts_left


class InvalidPassword(TelegramLoginError):
    code = "invalid_password"

    def __init__(self, attempts_left: int) -> None:
        super().__init__(f"La contraseña de verificación en dos pasos es incorrecta. Te quedan {attempts_left} intentos.")
        self.attempts_left = attempts_left


class CodeExpired(TelegramLoginError):
    code = "code_expired"

    def __init__(self) -> None:
        super().__init__("El código venció. Pedí uno nuevo.")


class TooManyAttempts(TelegramLoginError):
    code = "too_many_attempts"

    def __init__(self) -> None:
        super().__init__("Demasiados intentos fallidos. Empezá de nuevo para pedir un código nuevo.")


class LoginFailed(TelegramLoginError):
    """Any unexpected failure while signing in; the pending login is discarded."""

    code = "login_failed"

    def __init__(self) -> None:
        super().__init__("Telegram no pudo completar el inicio de sesión. Empezá de nuevo.")


class RateLimited(TelegramLoginError):
    code = "rate_limited"

    def __init__(self, retry_after: int) -> None:
        super().__init__(f"Demasiadas solicitudes. Reintentá en {retry_after} segundos.")
        self.retry_after = retry_after
