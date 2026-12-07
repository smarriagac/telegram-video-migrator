"""Validates and normalizes input for the in-app Telegram phone login, then delegates to the port."""
from __future__ import annotations

import re

from backend.domain.exceptions.telegram_login_exceptions import InvalidLoginInput
from backend.domain.ports.telegram_auth_port import LoginChallenge, LoginStatus, TelegramAuthPort

_PHONE = re.compile(r"^\+[0-9]{7,15}$")
_API_HASH = re.compile(r"^[a-f0-9]{32}$", re.IGNORECASE)
_CODE = re.compile(r"^[0-9]{4,8}$")


def _parse_api_id(value: str) -> int:
    cleaned = str(value).strip()
    # ASCII only: str.isdigit() also accepts superscripts and other scripts' digits that int() rejects.
    if not re.fullmatch(r"[0-9]+", cleaned) or int(cleaned) <= 0:
        raise InvalidLoginInput("El API ID debe ser un número positivo.")
    return int(cleaned)


def _parse_api_hash(value: str) -> str:
    cleaned = str(value).strip()
    if not _API_HASH.match(cleaned):
        raise InvalidLoginInput("El API Hash debe tener 32 caracteres hexadecimales.")
    return cleaned


class TelegramPhoneLoginUseCase:
    def __init__(self, auth_port: TelegramAuthPort) -> None:
        self._auth = auth_port

    async def start(self, owner: str, api_id: str, api_hash: str, phone: str) -> LoginChallenge:
        parsed_id = _parse_api_id(api_id)
        parsed_hash = _parse_api_hash(api_hash)
        normalized_phone = re.sub(r"[\s\-().]", "", phone or "")
        if not _PHONE.match(normalized_phone):
            raise InvalidLoginInput("El teléfono debe estar en formato internacional, por ejemplo +5491112345678.")
        return await self._auth.start(owner, parsed_id, parsed_hash, normalized_phone)

    async def submit_code(self, owner: str, login_id: str, code: str) -> LoginStatus:
        digits = re.sub(r"[\s\-]", "", code or "")
        if not _CODE.match(digits):
            raise InvalidLoginInput("El código tiene entre 4 y 8 dígitos.")
        return await self._auth.submit_code(owner, login_id, digits)

    async def submit_password(self, owner: str, login_id: str, password: str) -> LoginStatus:
        if not password:
            raise InvalidLoginInput("Ingresá la contraseña de verificación en dos pasos.")
        return await self._auth.submit_password(owner, login_id, password)

    async def cancel(self, owner: str, login_id: str) -> None:
        await self._auth.cancel(owner, login_id)

    async def consume_session(self, owner: str, login_id: str, api_id: str, api_hash: str) -> str:
        return await self._auth.consume_session(owner, login_id, _parse_api_id(api_id), _parse_api_hash(api_hash))
