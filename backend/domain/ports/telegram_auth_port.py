"""Port for the interactive Telegram login (phone -> code -> optional 2FA)."""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from enum import Enum


class LoginStatus(str, Enum):
    CODE_SENT = "code_sent"
    PASSWORD_REQUIRED = "password_required"
    AUTHORIZED = "authorized"


@dataclass(frozen=True)
class LoginChallenge:
    login_id: str
    expires_in: int


class TelegramAuthPort(ABC):
    """`owner` binds every pending login to the user that started it."""

    @abstractmethod
    async def start(self, owner: str, api_id: int, api_hash: str, phone: str) -> LoginChallenge: ...

    @abstractmethod
    async def submit_code(self, owner: str, login_id: str, code: str) -> LoginStatus: ...

    @abstractmethod
    async def submit_password(self, owner: str, login_id: str, password: str) -> LoginStatus: ...

    @abstractmethod
    async def cancel(self, owner: str, login_id: str) -> None: ...

    @abstractmethod
    async def consume_session(self, owner: str, login_id: str, api_id: int, api_hash: str) -> str:
        """Return the authorized session string once and forget it."""
