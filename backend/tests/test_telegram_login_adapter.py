"""Tests for the in-app Telegram phone-code login (adapter with an in-memory pending store)."""
from __future__ import annotations

from types import SimpleNamespace

import asyncio

import pytest
from telethon import errors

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
from backend.domain.ports.telegram_auth_port import LoginStatus
from backend.infrastructure.telegram.telethon_auth_adapter import TelethonAuthAdapter

API_ID = 12345678
API_HASH = "0123456789abcdef0123456789abcdef"
PHONE = "+5491112345678"


class FakeClock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


class FakeClient:
    """Stands in for TelegramClient. `sign_in_results` is consumed one item per call."""

    def __init__(self) -> None:
        self.connected = False
        self.disconnected = False
        self.sent_to: list[str] = []
        self.send_error: Exception | None = None
        self.sign_in_results: list[object] = []
        self.sign_in_calls: list[dict] = []
        self.session = SimpleNamespace(save=lambda: "SESSION-STRING")
        self.logged_out = False
        self.sign_in_gate: asyncio.Event | None = None
        self.send_gate: asyncio.Event | None = None

    async def connect(self) -> None:
        self.connected = True

    async def disconnect(self) -> None:
        self.disconnected = True

    async def log_out(self) -> None:
        self.logged_out = True

    async def send_code_request(self, phone: str):
        if self.send_gate is not None:
            await self.send_gate.wait()
        if self.send_error:
            raise self.send_error
        self.sent_to.append(phone)
        return SimpleNamespace(phone_code_hash="hash-1")

    async def sign_in(self, **kwargs):
        self.sign_in_calls.append(kwargs)
        if self.sign_in_gate is not None:
            await self.sign_in_gate.wait()
        result = self.sign_in_results.pop(0)
        if isinstance(result, Exception):
            raise result
        return result


class Harness:
    def __init__(self, **kwargs) -> None:
        self.clock = FakeClock()
        self.clients: list[FakeClient] = []

        self.send_gate: asyncio.Event | None = None

        def factory(api_id: int, api_hash: str) -> FakeClient:
            client = FakeClient()
            client.send_gate = self.send_gate
            self.clients.append(client)
            return client

        self.adapter = TelethonAuthAdapter(client_factory=factory, clock=self.clock, **kwargs)

    @property
    def client(self) -> FakeClient:
        return self.clients[-1]


@pytest.fixture
def h() -> Harness:
    return Harness()


async def start(h: Harness, owner: str = "1"):
    return await h.adapter.start(owner, API_ID, API_HASH, PHONE)


# --- happy path ---------------------------------------------------------------------------

async def test_start_sends_the_code_and_returns_an_opaque_expiring_challenge(h):
    challenge = await start(h)
    assert len(challenge.login_id) >= 16
    assert challenge.expires_in == 600
    assert h.client.connected and h.client.sent_to == [PHONE]


async def test_correct_code_authorizes_and_disconnects_the_throwaway_client(h):
    challenge = await start(h)
    h.client.sign_in_results = [object()]
    status = await h.adapter.submit_code("1", challenge.login_id, "12345")
    assert status is LoginStatus.AUTHORIZED
    assert h.client.sign_in_calls == [{"phone": PHONE, "code": "12345", "phone_code_hash": "hash-1"}]
    assert h.client.disconnected is True


async def test_consume_session_returns_the_session_once_and_forgets_it(h):
    challenge = await start(h)
    h.client.sign_in_results = [object()]
    await h.adapter.submit_code("1", challenge.login_id, "12345")
    assert await h.adapter.consume_session("1", challenge.login_id, API_ID, API_HASH) == "SESSION-STRING"
    with pytest.raises(LoginNotFound):
        await h.adapter.consume_session("1", challenge.login_id, API_ID, API_HASH)


# --- two factor ---------------------------------------------------------------------------

async def test_account_with_2fa_asks_for_the_password_without_counting_an_attempt(h):
    challenge = await start(h)
    h.client.sign_in_results = [errors.SessionPasswordNeededError(request=None), object()]
    assert await h.adapter.submit_code("1", challenge.login_id, "12345") is LoginStatus.PASSWORD_REQUIRED
    assert h.client.disconnected is False
    assert await h.adapter.submit_password("1", challenge.login_id, "s3cret") is LoginStatus.AUTHORIZED
    assert h.client.sign_in_calls[-1] == {"password": "s3cret"}


async def test_wrong_2fa_password_is_rejected_and_can_be_retried(h):
    challenge = await start(h)
    h.client.sign_in_results = [
        errors.SessionPasswordNeededError(request=None),
        errors.PasswordHashInvalidError(request=None),
        object(),
    ]
    await h.adapter.submit_code("1", challenge.login_id, "12345")
    with pytest.raises(InvalidPassword):
        await h.adapter.submit_password("1", challenge.login_id, "bad")
    assert await h.adapter.submit_password("1", challenge.login_id, "good") is LoginStatus.AUTHORIZED


async def test_password_before_code_and_code_after_authorization_are_state_errors(h):
    challenge = await start(h)
    with pytest.raises(InvalidLoginState):
        await h.adapter.submit_password("1", challenge.login_id, "x")
    h.client.sign_in_results = [object()]
    await h.adapter.submit_code("1", challenge.login_id, "12345")
    with pytest.raises(InvalidLoginState):
        await h.adapter.submit_code("1", challenge.login_id, "12345")


# --- failures -----------------------------------------------------------------------------

async def test_wrong_code_reports_remaining_attempts_then_locks_the_login(h):
    challenge = await start(h)
    h.client.sign_in_results = [errors.PhoneCodeInvalidError(request=None)] * 5
    for expected_left in (4, 3, 2, 1):
        with pytest.raises(InvalidCode) as exc:
            await h.adapter.submit_code("1", challenge.login_id, "00000")
        assert exc.value.attempts_left == expected_left
    with pytest.raises(TooManyAttempts):
        await h.adapter.submit_code("1", challenge.login_id, "00000")
    assert h.client.disconnected is True
    with pytest.raises(LoginNotFound):
        await h.adapter.submit_code("1", challenge.login_id, "12345")


async def test_expired_code_discards_the_login(h):
    challenge = await start(h)
    h.client.sign_in_results = [errors.PhoneCodeExpiredError(request=None)]
    with pytest.raises(CodeExpired):
        await h.adapter.submit_code("1", challenge.login_id, "12345")
    assert h.client.disconnected is True
    with pytest.raises(LoginNotFound):
        await h.adapter.submit_code("1", challenge.login_id, "12345")


async def test_telegram_rejections_when_requesting_the_code_become_domain_errors(h):
    h = Harness()
    original = h.adapter._client_factory

    def failing_factory(api_id, api_hash):
        client = original(api_id, api_hash)
        client.send_error = errors.PhoneNumberInvalidError(request=None)
        return client

    h.adapter._client_factory = failing_factory
    with pytest.raises(InvalidLoginInput):
        await start(h)
    assert h.client.disconnected is True


async def test_flood_wait_is_reported_with_retry_after(h):
    original = h.adapter._client_factory

    def factory(api_id, api_hash):
        client = original(api_id, api_hash)
        client.send_error = errors.FloodWaitError(request=None, capture=42)
        return client

    h.adapter._client_factory = factory
    with pytest.raises(RateLimited) as exc:
        await start(h)
    assert exc.value.retry_after == 42
    assert h.client.disconnected is True


# --- expiry, ownership, limits ------------------------------------------------------------

async def test_pending_logins_expire(h):
    challenge = await start(h)
    h.clock.advance(601)
    with pytest.raises(LoginNotFound):
        await h.adapter.submit_code("1", challenge.login_id, "12345")
    assert h.client.disconnected is True


async def test_another_user_cannot_use_or_cancel_a_login_and_gets_not_found(h):
    challenge = await start(h, owner="1")
    h.client.sign_in_results = [object()]
    with pytest.raises(LoginNotFound):
        await h.adapter.submit_code("2", challenge.login_id, "12345")
    await h.adapter.cancel("2", challenge.login_id)
    assert h.client.disconnected is False
    assert await h.adapter.submit_code("1", challenge.login_id, "12345") is LoginStatus.AUTHORIZED


async def test_unknown_login_id_is_not_found(h):
    with pytest.raises(LoginNotFound):
        await h.adapter.submit_code("1", "does-not-exist", "12345")


async def test_cancel_disconnects_and_is_idempotent(h):
    challenge = await start(h)
    await h.adapter.cancel("1", challenge.login_id)
    assert h.client.disconnected is True
    await h.adapter.cancel("1", challenge.login_id)
    with pytest.raises(LoginNotFound):
        await h.adapter.submit_code("1", challenge.login_id, "12345")


async def test_starting_again_replaces_the_previous_pending_login_of_that_user(h):
    first = await start(h)
    first_client = h.client
    await start(h)
    assert first_client.disconnected is True
    with pytest.raises(LoginNotFound):
        await h.adapter.submit_code("1", first.login_id, "12345")


async def test_code_requests_are_rate_limited_per_user_and_recover_after_the_window(h):
    for _ in range(5):
        await start(h)
    with pytest.raises(RateLimited) as exc:
        await start(h)
    assert exc.value.retry_after > 0
    await start(h, owner="2")  # another user is unaffected
    h.clock.advance(601)
    await start(h)


async def test_consume_requires_authorization_ownership_and_matching_api_credentials(h):
    challenge = await start(h)
    with pytest.raises(InvalidLoginState):
        await h.adapter.consume_session("1", challenge.login_id, API_ID, API_HASH)
    h.client.sign_in_results = [object()]
    await h.adapter.submit_code("1", challenge.login_id, "12345")
    with pytest.raises(LoginNotFound):
        await h.adapter.consume_session("2", challenge.login_id, API_ID, API_HASH)
    with pytest.raises(InvalidLoginInput):
        await h.adapter.consume_session("1", challenge.login_id, API_ID + 1, API_HASH)
    with pytest.raises(InvalidLoginInput):
        await h.adapter.consume_session("1", challenge.login_id, API_ID, "f" * 32)
    # a wrong attempt must not burn the session
    assert await h.adapter.consume_session("1", challenge.login_id, API_ID, API_HASH) == "SESSION-STRING"


async def test_secrets_never_appear_in_exception_messages(h):
    challenge = await start(h)
    h.client.sign_in_results = [errors.PhoneCodeInvalidError(request=None)]
    with pytest.raises(InvalidCode) as exc:
        await h.adapter.submit_code("1", challenge.login_id, "98765")
    assert "98765" not in str(exc.value)
    assert API_HASH not in str(exc.value)


# --- verification findings: unexpected errors, races, concurrency ----------------------------

async def test_unexpected_telegram_error_on_code_is_a_domain_error_and_discards_the_login(h):
    challenge = await start(h)
    h.client.sign_in_results = [ConnectionError("network down")]
    with pytest.raises(LoginFailed):
        await h.adapter.submit_code("1", challenge.login_id, "12345")
    assert h.client.disconnected is True
    with pytest.raises(LoginNotFound):
        await h.adapter.submit_code("1", challenge.login_id, "12345")


async def test_a_number_without_a_telegram_account_is_reported_as_invalid_input(h):
    challenge = await start(h)
    h.client.sign_in_results = [errors.PhoneNumberUnoccupiedError(request=None)]
    with pytest.raises(InvalidLoginInput):
        await h.adapter.submit_code("1", challenge.login_id, "12345")
    assert h.client.disconnected is True


@pytest.mark.parametrize(
    "error", [ConnectionError("x"), errors.SrpIdInvalidError(request=None), errors.PhoneCodeHashEmptyError(request=None)]
)
async def test_unexpected_errors_on_password_never_escape_as_raw_exceptions(h, error):
    challenge = await start(h)
    h.client.sign_in_results = [errors.SessionPasswordNeededError(request=None), error]
    await h.adapter.submit_code("1", challenge.login_id, "12345")
    with pytest.raises(LoginFailed):
        await h.adapter.submit_password("1", challenge.login_id, "pw")
    assert h.client.disconnected is True


async def _submit_during(h, interfere):
    """Holds sign_in open, runs `interfere`, then lets sign_in succeed."""
    challenge = await start(h)
    first_client = h.client
    first_client.sign_in_gate = asyncio.Event()
    first_client.sign_in_results = [object()]
    task = asyncio.create_task(h.adapter.submit_code("1", challenge.login_id, "12345"))
    await asyncio.sleep(0)
    await asyncio.sleep(0)
    await interfere(challenge)
    first_client.sign_in_gate.set()
    return task, first_client


async def test_cancel_while_signing_in_fails_cleanly_and_does_not_leave_an_authorized_session(h):
    task, client = await _submit_during(h, lambda c: h.adapter.cancel("1", c.login_id))
    with pytest.raises(LoginNotFound):
        await task
    assert client.disconnected is True and client.logged_out is True


async def test_restarting_while_signing_in_fails_cleanly_and_discards_the_orphan_session(h):
    task, client = await _submit_during(h, lambda c: start(h))
    with pytest.raises(LoginNotFound):
        await task
    assert client.disconnected is True and client.logged_out is True


async def test_expiry_while_signing_in_fails_cleanly(h):
    async def expire(challenge):
        h.clock.advance(601)
        await start(h, owner="2")  # any request purges expired logins

    task, client = await _submit_during(h, expire)
    with pytest.raises(LoginNotFound):
        await task
    assert client.logged_out is True


async def test_concurrent_starts_for_one_user_leave_a_single_pending_login():
    h = Harness()
    h.send_gate = asyncio.Event()
    tasks = [asyncio.create_task(start(h)) for _ in range(5)]
    for _ in range(10):
        await asyncio.sleep(0)
    h.send_gate.set()
    await asyncio.gather(*tasks)
    assert len(h.adapter._pending) == 1
    assert sum(1 for c in h.clients if not c.disconnected) == 1


async def test_cancelling_the_request_during_start_still_closes_the_connection():
    h = Harness()
    h.send_gate = asyncio.Event()
    task = asyncio.create_task(start(h))
    for _ in range(5):
        await asyncio.sleep(0)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert h.client.disconnected is True
