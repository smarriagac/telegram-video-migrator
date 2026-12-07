"""HTTP contract of the in-app Telegram phone login (router + use case, fake port/audit/save)."""
from __future__ import annotations

import json
from types import SimpleNamespace

import httpx
import pytest

from backend.domain.entities.user import Role, User
from backend.domain.exceptions.telegram_login_exceptions import (
    InvalidCode,
    LoginFailed,
    LoginNotFound,
    RateLimited,
    TooManyAttempts,
)
from backend.domain.ports.telegram_auth_port import LoginChallenge, LoginStatus, TelegramAuthPort
from backend.application.use_cases.telegram_phone_login_use_case import TelegramPhoneLoginUseCase
from backend.main import app
from backend.presentation import dependencies as deps

HASH = "0123456789abcdef0123456789abcdef"
BASE = "/api/settings/credentials"
SECRET_CODE = "98765"
SECRET_PASSWORD = "my-2fa-password"
SECRET_SESSION = "SESSION-SECRET-VALUE"


class FakePort(TelegramAuthPort):
    def __init__(self) -> None:
        self.calls: list[tuple] = []
        self.next_error: Exception | None = None
        self.code_status = LoginStatus.AUTHORIZED

    def _maybe_raise(self) -> None:
        if self.next_error:
            err, self.next_error = self.next_error, None
            raise err

    async def start(self, owner, api_id, api_hash, phone):
        self.calls.append(("start", owner, api_id, api_hash, phone))
        self._maybe_raise()
        return LoginChallenge(login_id="login-1", expires_in=600)

    async def submit_code(self, owner, login_id, code):
        self.calls.append(("code", owner, login_id, code))
        self._maybe_raise()
        return self.code_status

    async def submit_password(self, owner, login_id, password):
        self.calls.append(("password", owner, login_id, password))
        self._maybe_raise()
        return LoginStatus.AUTHORIZED

    async def cancel(self, owner, login_id):
        self.calls.append(("cancel", owner, login_id))

    async def consume_session(self, owner, login_id, api_id, api_hash):
        self.calls.append(("consume", owner, login_id, api_id, api_hash))
        self._maybe_raise()
        return SECRET_SESSION


class FakeAudit:
    def __init__(self) -> None:
        self.logs = []

    async def record_audit_log(self, log):
        self.logs.append(log)


class FakeSave:
    def __init__(self) -> None:
        self.kwargs = None

    async def execute(self, **kwargs):
        self.kwargs = kwargs
        return SimpleNamespace(id=3, name=kwargs["name"], phone=kwargs["phone"], is_active=True, created_at=None)


def make_user(role: Role = Role.ADMIN) -> User:
    return User(id=7, email="admin@example.com", password_hash="x", role=role, is_active=True)


@pytest.fixture
def ctx(monkeypatch):
    port, audit, save = FakePort(), FakeAudit(), FakeSave()
    refreshed = []

    async def fake_refresh():
        refreshed.append(True)

    monkeypatch.setattr(deps, "refresh_telegram_client_pool", fake_refresh)
    app.dependency_overrides[deps.get_current_user] = lambda: make_user()
    app.dependency_overrides[deps.get_phone_login_use_case] = lambda: TelegramPhoneLoginUseCase(port)
    app.dependency_overrides[deps.get_audit_repository] = lambda: audit
    app.dependency_overrides[deps.get_save_credentials_use_case] = lambda: save
    yield SimpleNamespace(port=port, audit=audit, save=save, refreshed=refreshed)
    for dep in (
        deps.get_current_user,
        deps.get_phone_login_use_case,
        deps.get_audit_repository,
        deps.get_save_credentials_use_case,
    ):
        app.dependency_overrides.pop(dep, None)


async def call(method: str, path: str, **kwargs) -> httpx.Response:
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        return await client.request(method, BASE + path, **kwargs)


START = {"api_id": "12345678", "api_hash": HASH, "phone": "+54 9 11 1234-5678"}


def audit_text(ctx) -> str:
    return json.dumps([vars(log) for log in ctx.audit.logs], default=str)


# --- access control -------------------------------------------------------------------------

@pytest.mark.parametrize("role", [Role.OPERATOR, Role.VIEWER])
@pytest.mark.parametrize(
    "method,path,body",
    [
        ("POST", "/login/start", START),
        ("POST", "/login/code", {"login_id": "x", "code": "12345"}),
        ("POST", "/login/password", {"login_id": "x", "password": "p"}),
        ("DELETE", "/login/x", None),
    ],
)
async def test_only_admins_can_use_the_login_endpoints(ctx, role, method, path, body):
    app.dependency_overrides[deps.get_current_user] = lambda: make_user(role)
    res = await call(method, path, json=body)
    assert res.status_code == 403
    assert ctx.port.calls == []


# --- start ----------------------------------------------------------------------------------

async def test_start_returns_only_an_opaque_id_and_binds_the_login_to_the_user(ctx):
    res = await call("POST", "/login/start", json=START)
    assert res.status_code == 200
    assert res.json() == {"login_id": "login-1", "expires_in": 600}
    assert ctx.port.calls == [("start", "7", 12345678, HASH, "+5491112345678")]


async def test_start_audits_the_request_with_a_masked_phone_and_no_secrets(ctx):
    await call("POST", "/login/start", json=START)
    [log] = ctx.audit.logs
    assert log.action == "TG_LOGIN_CODE_SENT"
    assert log.user_id == 7 and log.user_email == "admin@example.com"
    text = audit_text(ctx)
    assert "+5491112345678" not in text and HASH not in text
    assert "5678" in text  # only the tail of the phone is kept


async def test_start_rejects_invalid_input_with_a_machine_readable_reason(ctx):
    res = await call("POST", "/login/start", json={**START, "phone": "123"})
    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "invalid_input"
    assert ctx.port.calls == []
    assert [log.action for log in ctx.audit.logs] == ["TG_LOGIN_FAILED"]


async def test_start_rate_limit_maps_to_429_with_retry_after(ctx):
    ctx.port.next_error = RateLimited(42)
    res = await call("POST", "/login/start", json=START)
    assert res.status_code == 429
    assert res.headers["retry-after"] == "42"
    assert res.json()["detail"]["code"] == "rate_limited"


# --- code and password ----------------------------------------------------------------------

async def test_correct_code_authorizes_without_returning_any_session(ctx):
    res = await call("POST", "/login/code", json={"login_id": "login-1", "code": SECRET_CODE})
    assert res.status_code == 200
    assert res.json() == {"status": "authorized"}
    assert SECRET_SESSION not in res.text
    assert [log.action for log in ctx.audit.logs] == ["TG_LOGIN_SUCCESS"]
    assert SECRET_CODE not in audit_text(ctx)


async def test_account_with_2fa_reports_password_required_and_is_not_a_success_yet(ctx):
    ctx.port.code_status = LoginStatus.PASSWORD_REQUIRED
    res = await call("POST", "/login/code", json={"login_id": "login-1", "code": SECRET_CODE})
    assert res.json() == {"status": "password_required"}
    assert ctx.audit.logs == []


async def test_password_step_authorizes_and_never_audits_the_password(ctx):
    res = await call("POST", "/login/password", json={"login_id": "login-1", "password": SECRET_PASSWORD})
    assert res.status_code == 200 and res.json() == {"status": "authorized"}
    assert [log.action for log in ctx.audit.logs] == ["TG_LOGIN_SUCCESS"]
    assert SECRET_PASSWORD not in audit_text(ctx) + res.text


async def test_wrong_code_returns_400_with_attempts_left_and_is_audited_without_the_code(ctx):
    ctx.port.next_error = InvalidCode(3)
    res = await call("POST", "/login/code", json={"login_id": "login-1", "code": SECRET_CODE})
    assert res.status_code == 400
    detail = res.json()["detail"]
    assert detail["code"] == "invalid_code" and detail["attempts_left"] == 3
    [log] = ctx.audit.logs
    assert log.action == "TG_LOGIN_FAILED" and SECRET_CODE not in audit_text(ctx)


async def test_too_many_attempts_maps_to_429(ctx):
    ctx.port.next_error = TooManyAttempts()
    res = await call("POST", "/login/code", json={"login_id": "login-1", "code": SECRET_CODE})
    assert res.status_code == 429
    assert res.json()["detail"]["code"] == "too_many_attempts"


async def test_unexpected_login_failures_are_a_handled_400_and_are_audited(ctx):
    ctx.port.next_error = LoginFailed()
    res = await call("POST", "/login/code", json={"login_id": "login-1", "code": SECRET_CODE})
    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "login_failed"
    assert [log.action for log in ctx.audit.logs] == ["TG_LOGIN_FAILED"]


async def test_unknown_or_expired_login_maps_to_404(ctx):
    ctx.port.next_error = LoginNotFound()
    res = await call("POST", "/login/code", json={"login_id": "nope", "code": SECRET_CODE})
    assert res.status_code == 404
    assert res.json()["detail"]["code"] == "login_not_found"


async def test_cancel_is_idempotent_and_scoped_to_the_user(ctx):
    res = await call("DELETE", "/login/login-1")
    assert res.status_code == 200
    assert ctx.port.calls == [("cancel", "7", "login-1")]


# --- saving the account ---------------------------------------------------------------------

SAVE = {"name": "Cuenta Test Login", "phone": "+5491112345678", "api_id": "12345678", "api_hash": HASH}


async def test_save_with_login_id_takes_the_session_from_the_server_not_from_the_client(ctx):
    res = await call("POST", "", json={**SAVE, "login_id": "login-1"})
    assert res.status_code == 201
    assert res.json()["has_session"] is True
    assert ("consume", "7", "login-1", 12345678, HASH) in ctx.port.calls
    assert ctx.save.kwargs["session_string"] == SECRET_SESSION
    assert SECRET_SESSION not in res.text
    assert ctx.refreshed == [True]


async def test_save_with_an_unknown_login_id_does_not_create_an_account(ctx):
    ctx.port.next_error = LoginNotFound()
    res = await call("POST", "", json={**SAVE, "login_id": "nope"})
    assert res.status_code == 404
    assert ctx.save.kwargs is None


async def test_save_rejects_login_id_together_with_a_pasted_session(ctx):
    res = await call("POST", "", json={**SAVE, "login_id": "login-1", "session_string": "1ABC"})
    assert res.status_code == 400
    assert ctx.save.kwargs is None


async def test_save_without_login_id_keeps_the_previous_behaviour(ctx):
    res = await call("POST", "", json={**SAVE, "session_string": "1PASTED"})
    assert res.status_code == 201
    assert ctx.save.kwargs["session_string"] == "1PASTED"
    assert not any(c[0] == "consume" for c in ctx.port.calls)
    res = await call("POST", "", json=SAVE)
    assert res.json()["has_session"] is False
