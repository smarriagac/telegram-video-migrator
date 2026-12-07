"""Input validation and normalization of the phone login use case."""
from __future__ import annotations

import pytest

from backend.application.use_cases.telegram_phone_login_use_case import TelegramPhoneLoginUseCase
from backend.domain.exceptions.telegram_login_exceptions import InvalidLoginInput
from backend.domain.ports.telegram_auth_port import LoginChallenge, LoginStatus, TelegramAuthPort

HASH = "0123456789abcdef0123456789abcdef"


class RecordingPort(TelegramAuthPort):
    def __init__(self) -> None:
        self.calls: list[tuple] = []

    async def start(self, owner, api_id, api_hash, phone):
        self.calls.append(("start", owner, api_id, api_hash, phone))
        return LoginChallenge(login_id="abc", expires_in=600)

    async def submit_code(self, owner, login_id, code):
        self.calls.append(("code", owner, login_id, code))
        return LoginStatus.AUTHORIZED

    async def submit_password(self, owner, login_id, password):
        self.calls.append(("password", owner, login_id, password))
        return LoginStatus.AUTHORIZED

    async def cancel(self, owner, login_id):
        self.calls.append(("cancel", owner, login_id))

    async def consume_session(self, owner, login_id, api_id, api_hash):
        self.calls.append(("consume", owner, login_id, api_id, api_hash))
        return "SESSION"


@pytest.fixture
def port() -> RecordingPort:
    return RecordingPort()


@pytest.fixture
def uc(port) -> TelegramPhoneLoginUseCase:
    return TelegramPhoneLoginUseCase(port)


async def test_start_normalizes_the_phone_and_casts_api_id(uc, port):
    await uc.start("7", "12345678", f" {HASH} ", "+54 (9) 11-1234-5678")
    assert port.calls == [("start", "7", 12345678, HASH, "+5491112345678")]


@pytest.mark.parametrize("phone", ["", "5491112345678", "+54", "+54abc1234567", "+" + "1" * 16])
async def test_start_rejects_invalid_phones(uc, port, phone):
    with pytest.raises(InvalidLoginInput):
        await uc.start("7", "12345678", HASH, phone)
    assert port.calls == []


@pytest.mark.parametrize("api_id", ["", "abc", "-5", "0", "12 34"])
async def test_start_rejects_invalid_api_ids(uc, port, api_id):
    with pytest.raises(InvalidLoginInput):
        await uc.start("7", api_id, HASH, "+5491112345678")
    assert port.calls == []


@pytest.mark.parametrize("api_hash", ["", "short", "z" * 32, "a" * 31])
async def test_start_rejects_invalid_api_hashes(uc, port, api_hash):
    with pytest.raises(InvalidLoginInput):
        await uc.start("7", "12345678", api_hash, "+5491112345678")
    assert port.calls == []


async def test_code_is_stripped_to_digits_and_must_look_like_a_login_code(uc, port):
    await uc.submit_code("7", "abc", " 12 345 ")
    assert port.calls == [("code", "7", "abc", "12345")]
    for bad in ["", "abc", "12", "1234567890"]:
        with pytest.raises(InvalidLoginInput):
            await uc.submit_code("7", "abc", bad)


async def test_password_is_required_and_passed_through_untouched(uc, port):
    await uc.submit_password("7", "abc", "  spaces matter  ")
    assert port.calls == [("password", "7", "abc", "  spaces matter  ")]
    with pytest.raises(InvalidLoginInput):
        await uc.submit_password("7", "abc", "")


async def test_cancel_and_consume_delegate(uc, port):
    await uc.cancel("7", "abc")
    assert await uc.consume_session("7", "abc", "12345678", HASH) == "SESSION"
    assert port.calls == [("cancel", "7", "abc"), ("consume", "7", "abc", 12345678, HASH)]


@pytest.mark.parametrize("phone", ["+\u0665\u0664\u0669\u0661\u0661\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668"])
async def test_non_ascii_digits_are_rejected_in_phones(uc, port, phone):
    with pytest.raises(InvalidLoginInput):
        await uc.start("7", "12345678", HASH, phone)
    assert port.calls == []


@pytest.mark.parametrize("api_id", ["\u00b2", "\u0661\u0662\u0663", "\u00b9\u00b2"])
async def test_non_ascii_digits_are_rejected_in_api_ids_without_crashing(uc, port, api_id):
    with pytest.raises(InvalidLoginInput):
        await uc.start("7", api_id, HASH, "+5491112345678")
    with pytest.raises(InvalidLoginInput):
        await uc.consume_session("7", "abc", api_id, HASH)
    assert port.calls == []


async def test_non_ascii_digits_are_rejected_in_codes(uc, port):
    with pytest.raises(InvalidLoginInput):
        await uc.submit_code("7", "abc", "\u0661\u0662\u0663\u0664\u0665")
    assert port.calls == []
