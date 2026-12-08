"""Telethon implementation of TelegramAuthPort.

Pending logins live only in memory: owner-bound, expiring, attempt-limited. The code, the 2FA
password and the session string are never logged. A throwaway TelegramClient is used on purpose;
`configure_telegram_client` would overwrite the application's global singleton.
"""
from __future__ import annotations

import asyncio
import hmac
import secrets
import time
from collections import defaultdict, deque
from dataclasses import dataclass, field
from typing import Any, Callable

from telethon import TelegramClient, errors
from telethon.sessions import StringSession

from backend.domain.exceptions.telegram_login_exceptions import (
    CodeExpired,
    InvalidCode,
    InvalidLoginInput,
    InvalidLoginState,
    InvalidPassword,
    LoginFailed,
    LoginNotFound,
    RateLimited,
    TooManyAttempts,
)
from backend.domain.ports.telegram_auth_port import LoginChallenge, LoginStatus, TelegramAuthPort


def _default_client_factory(api_id: int, api_hash: str) -> TelegramClient:
    return TelegramClient(StringSession(), api_id, api_hash)


@dataclass
class _PendingLogin:
    owner: str
    api_id: int
    api_hash: str
    phone: str
    phone_code_hash: str
    client: Any
    expires_at: float
    status: LoginStatus = LoginStatus.CODE_SENT
    attempts: int = 0
    session: str | None = None
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


class TelethonAuthAdapter(TelegramAuthPort):
    def __init__(
        self,
        client_factory: Callable[[int, str], Any] = _default_client_factory,
        clock: Callable[[], float] = time.monotonic,
        ttl_seconds: int = 600,
        max_attempts: int = 5,
        max_starts_per_window: int = 5,
        start_window_seconds: int = 600,
    ) -> None:
        self._client_factory = client_factory
        self._clock = clock
        self._ttl = ttl_seconds
        self._max_attempts = max_attempts
        self._max_starts = max_starts_per_window
        self._window = start_window_seconds
        self._pending: dict[str, _PendingLogin] = {}
        self._starts: dict[str, deque[float]] = defaultdict(deque)
        self._start_locks: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)

    # --- helpers -----------------------------------------------------------------------

    @staticmethod
    async def _disconnect(client: Any) -> None:
        if client is None:
            return
        try:
            await client.disconnect()
        except Exception:
            pass

    async def _drop(self, login_id: str) -> None:
        pending = self._pending.pop(login_id, None)
        if pending is not None:
            await self._disconnect(pending.client)
            pending.client = None

    async def _purge_expired(self) -> None:
        now = self._clock()
        for login_id in [k for k, p in self._pending.items() if p.expires_at <= now]:
            await self._drop(login_id)

    async def _get(self, owner: str, login_id: str) -> _PendingLogin:
        await self._purge_expired()
        pending = self._pending.get(login_id)
        if pending is None or not hmac.compare_digest(pending.owner, owner):
            raise LoginNotFound()
        return pending

    def _check_rate_limit(self, owner: str) -> None:
        now = self._clock()
        window = self._starts[owner]
        while window and window[0] <= now - self._window:
            window.popleft()
        if len(window) >= self._max_starts:
            raise RateLimited(max(1, int(window[0] + self._window - now) + 1))
        window.append(now)

    async def _register_failure(self, login_id: str, pending: _PendingLogin, error_cls: type) -> None:
        pending.attempts += 1
        if pending.attempts >= self._max_attempts:
            await self._drop(login_id)
            raise TooManyAttempts()
        raise error_cls(self._max_attempts - pending.attempts)

    async def _authorize(self, login_id: str, pending: _PendingLogin, client: Any) -> LoginStatus:
        if self._pending.get(login_id) is not pending:
            # Cancelled, replaced or expired while sign_in was running: do not leave an authorized
            # Telegram session behind that nobody can use or see.
            await self._discard_orphan(client)
            raise LoginNotFound()
        pending.session = client.session.save()
        await self._disconnect(client)
        pending.client = None
        pending.status = LoginStatus.AUTHORIZED
        return pending.status

    async def _discard_orphan(self, client: Any) -> None:
        try:
            await client.log_out()
        except Exception:
            pass
        await self._disconnect(client)

    async def _fail_unexpected(self, login_id: str, pending: _PendingLogin) -> None:
        """Maps any non-domain error to a handled one; the login is gone either way."""
        if self._pending.get(login_id) is not pending:
            raise LoginNotFound()
        await self._drop(login_id)
        raise LoginFailed()

    # --- port --------------------------------------------------------------------------

    async def start(self, owner: str, api_id: int, api_hash: str, phone: str) -> LoginChallenge:
        # Serialized per user so concurrent requests cannot leave several pending logins open.
        async with self._start_locks[owner]:
            await self._purge_expired()
            self._check_rate_limit(owner)

            for login_id in [k for k, p in self._pending.items() if p.owner == owner]:
                await self._drop(login_id)

            client = self._client_factory(api_id, api_hash)
            try:
                await client.connect()
                sent = await client.send_code_request(phone)
            except asyncio.CancelledError:
                await self._disconnect(client)
                raise
            except errors.FloodWaitError as exc:
                await self._disconnect(client)
                raise RateLimited(int(getattr(exc, "seconds", 60)) or 60) from None
            except (errors.PhoneNumberInvalidError, errors.PhoneNumberBannedError):
                await self._disconnect(client)
                raise InvalidLoginInput("Telegram no aceptó ese número de teléfono.") from None
            except (errors.ApiIdInvalidError, errors.ApiIdPublishedFloodError):
                await self._disconnect(client)
                raise InvalidLoginInput("Telegram rechazó el API ID o el API Hash. Revisalos en el paso 1.") from None
            except Exception:
                await self._disconnect(client)
                raise InvalidLoginInput("No se pudo pedir el código a Telegram. Reintentá en unos minutos.") from None

            login_id = secrets.token_urlsafe(24)
            self._pending[login_id] = _PendingLogin(
                owner=owner,
                api_id=api_id,
                api_hash=api_hash,
                phone=phone,
                phone_code_hash=sent.phone_code_hash,
                client=client,
                expires_at=self._clock() + self._ttl,
            )
            return LoginChallenge(login_id=login_id, expires_in=self._ttl)

    async def submit_code(self, owner: str, login_id: str, code: str) -> LoginStatus:
        pending = await self._get(owner, login_id)
        async with pending.lock:
            if pending.status is not LoginStatus.CODE_SENT or pending.client is None:
                raise InvalidLoginState("Este inicio de sesión ya no espera un código.")
            client = pending.client  # local reference: a concurrent cancel may clear pending.client
            try:
                await client.sign_in(phone=pending.phone, code=code, phone_code_hash=pending.phone_code_hash)
            except errors.SessionPasswordNeededError:
                pending.status = LoginStatus.PASSWORD_REQUIRED
                return pending.status
            except errors.PhoneCodeInvalidError:
                await self._register_failure(login_id, pending, InvalidCode)
            except (errors.PhoneCodeExpiredError, errors.PhoneCodeEmptyError):
                await self._drop(login_id)
                raise CodeExpired() from None
            except errors.PhoneNumberUnoccupiedError:
                await self._drop(login_id)
                raise InvalidLoginInput("Ese número no tiene una cuenta de Telegram.") from None
            except errors.FloodWaitError as exc:
                raise RateLimited(int(getattr(exc, "seconds", 60)) or 60) from None
            except asyncio.CancelledError:
                raise
            except Exception:
                await self._fail_unexpected(login_id, pending)
            return await self._authorize(login_id, pending, client)

    async def submit_password(self, owner: str, login_id: str, password: str) -> LoginStatus:
        pending = await self._get(owner, login_id)
        async with pending.lock:
            if pending.status is not LoginStatus.PASSWORD_REQUIRED or pending.client is None:
                raise InvalidLoginState("Este inicio de sesión no espera una contraseña.")
            client = pending.client
            try:
                await client.sign_in(password=password)
            except errors.PasswordHashInvalidError:
                await self._register_failure(login_id, pending, InvalidPassword)
            except errors.FloodWaitError as exc:
                raise RateLimited(int(getattr(exc, "seconds", 60)) or 60) from None
            except asyncio.CancelledError:
                raise
            except Exception:
                await self._fail_unexpected(login_id, pending)
            return await self._authorize(login_id, pending, client)

    async def cancel(self, owner: str, login_id: str) -> None:
        await self._purge_expired()
        pending = self._pending.get(login_id)
        if pending is not None and hmac.compare_digest(pending.owner, owner):
            await self._drop(login_id)

    async def consume_session(self, owner: str, login_id: str, api_id: int, api_hash: str) -> str:
        pending = await self._get(owner, login_id)
        if pending.status is not LoginStatus.AUTHORIZED or not pending.session:
            raise InvalidLoginState("El inicio de sesión todavía no fue verificado.")
        if pending.api_id != api_id or not hmac.compare_digest(pending.api_hash, api_hash):
            raise InvalidLoginInput("Las credenciales de API no coinciden con las usadas para iniciar sesión.")
        session = pending.session
        self._pending.pop(login_id, None)
        return session
