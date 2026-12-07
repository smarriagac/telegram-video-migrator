from __future__ import annotations

import logging
import re

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel

from backend.domain.entities.user import User, Role
from backend.domain.entities.telegram_account import TelegramAccount
from backend.domain.ports.telegram_account_repository_port import TelegramAccountRepositoryPort
from backend.domain.entities.audit_log import AuditLog
from backend.domain.exceptions.telegram_login_exceptions import (
    CodeExpired,
    InvalidCode,
    InvalidLoginInput,
    InvalidLoginState,
    InvalidPassword,
    LoginFailed,
    LoginNotFound,
    RateLimited,
    TelegramLoginError,
    TooManyAttempts,
)
from backend.domain.ports.audit_repository_port import AuditRepositoryPort
from backend.application.use_cases.save_telegram_credentials_use_case import SaveTelegramCredentialsUseCase
from backend.application.use_cases.telegram_phone_login_use_case import TelegramPhoneLoginUseCase
from backend.presentation.dependencies import (
    get_save_credentials_use_case,
    get_account_repository,
    get_audit_repository,
    get_phone_login_use_case,
    require_roles,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/settings/credentials", tags=["Settings & Credentials"])


class TelegramCredentialsRequest(BaseModel):
    name: str = "Cuenta Principal"
    phone: str | None = None
    api_id: str
    api_hash: str
    session_string: str | None = None
    # Id of a phone login already authorized on the server; replaces `session_string`.
    login_id: str | None = None


class StartLoginRequest(BaseModel):
    api_id: str
    api_hash: str
    phone: str


class SubmitCodeRequest(BaseModel):
    login_id: str
    code: str


class SubmitPasswordRequest(BaseModel):
    login_id: str
    password: str


class LoginChallengeResponse(BaseModel):
    login_id: str
    expires_in: int


class LoginStatusResponse(BaseModel):
    status: str


class TelegramAccountResponse(BaseModel):
    id: int
    name: str
    phone: str | None
    api_id_masked: str
    api_hash_masked: str
    has_session: bool
    is_active: bool
    created_at: str | None = None


def mask_credential(value: str) -> str:
    if not value or len(value) < 4:
        return "****"
    return f"{value[:3]}****{value[-2:]}"


_LOGIN_ERROR_STATUS: dict[type[TelegramLoginError], int] = {
    InvalidLoginInput: status.HTTP_400_BAD_REQUEST,
    InvalidCode: status.HTTP_400_BAD_REQUEST,
    InvalidPassword: status.HTTP_400_BAD_REQUEST,
    CodeExpired: status.HTTP_400_BAD_REQUEST,
    LoginFailed: status.HTTP_400_BAD_REQUEST,
    InvalidLoginState: status.HTTP_409_CONFLICT,
    LoginNotFound: status.HTTP_404_NOT_FOUND,
    TooManyAttempts: status.HTTP_429_TOO_MANY_REQUESTS,
    RateLimited: status.HTTP_429_TOO_MANY_REQUESTS,
}


def _login_http_error(exc: TelegramLoginError) -> HTTPException:
    detail: dict = {"code": exc.code, "message": exc.message}
    headers: dict[str, str] | None = None
    if isinstance(exc, (InvalidCode, InvalidPassword)):
        detail["attempts_left"] = exc.attempts_left
    if isinstance(exc, RateLimited):
        detail["retry_after"] = exc.retry_after
        headers = {"Retry-After": str(exc.retry_after)}
    return HTTPException(
        status_code=_LOGIN_ERROR_STATUS.get(type(exc), status.HTTP_400_BAD_REQUEST),
        detail=detail,
        headers=headers,
    )


def _mask_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    return f"***{digits[-4:]}" if len(digits) >= 4 else "***"


async def _audit_login(
    audit_repo: AuditRepositoryPort,
    user: User,
    raw_req: Request,
    action: str,
    details: dict | None = None,
) -> None:
    """Audit trail for login steps. Never pass codes, passwords, hashes or sessions in `details`."""
    try:
        await audit_repo.record_audit_log(
            AuditLog(
                id=None,
                action=action,
                user_id=user.id,
                user_email=user.email,
                resource="/api/settings/credentials/login",
                details=details,
                ip_address=raw_req.client.host if raw_req.client else None,
            )
        )
    except Exception as audit_err:
        logger.warning(f"Could not record audit log for {action}: {audit_err}")


@router.post("/login/start", response_model=LoginChallengeResponse)
async def start_phone_login(
    req: StartLoginRequest,
    raw_req: Request,
    use_case: TelegramPhoneLoginUseCase = Depends(get_phone_login_use_case),
    audit_repo: AuditRepositoryPort = Depends(get_audit_repository),
    current_user: User = Depends(require_roles([Role.ADMIN])),
) -> LoginChallengeResponse:
    """Admin-only: asks Telegram to send a login code to the phone. Nothing sensitive is returned."""
    try:
        challenge = await use_case.start(str(current_user.id), req.api_id, req.api_hash, req.phone)
    except TelegramLoginError as exc:
        await _audit_login(audit_repo, current_user, raw_req, "TG_LOGIN_FAILED", {"step": "start", "reason": exc.code})
        raise _login_http_error(exc)
    await _audit_login(audit_repo, current_user, raw_req, "TG_LOGIN_CODE_SENT", {"phone": _mask_phone(req.phone)})
    return LoginChallengeResponse(login_id=challenge.login_id, expires_in=challenge.expires_in)


async def _finish_login_step(
    audit_repo: AuditRepositoryPort,
    user: User,
    raw_req: Request,
    step: str,
    login_status: str,
) -> LoginStatusResponse:
    if login_status == "authorized":
        await _audit_login(audit_repo, user, raw_req, "TG_LOGIN_SUCCESS", {"step": step})
    return LoginStatusResponse(status=login_status)


@router.post("/login/code", response_model=LoginStatusResponse)
async def submit_login_code(
    req: SubmitCodeRequest,
    raw_req: Request,
    use_case: TelegramPhoneLoginUseCase = Depends(get_phone_login_use_case),
    audit_repo: AuditRepositoryPort = Depends(get_audit_repository),
    current_user: User = Depends(require_roles([Role.ADMIN])),
) -> LoginStatusResponse:
    """Admin-only: confirms the code. Returns `authorized` or `password_required` (2FA)."""
    try:
        result = await use_case.submit_code(str(current_user.id), req.login_id, req.code)
    except TelegramLoginError as exc:
        await _audit_login(audit_repo, current_user, raw_req, "TG_LOGIN_FAILED", {"step": "code", "reason": exc.code})
        raise _login_http_error(exc)
    return await _finish_login_step(audit_repo, current_user, raw_req, "code", result.value)


@router.post("/login/password", response_model=LoginStatusResponse)
async def submit_login_password(
    req: SubmitPasswordRequest,
    raw_req: Request,
    use_case: TelegramPhoneLoginUseCase = Depends(get_phone_login_use_case),
    audit_repo: AuditRepositoryPort = Depends(get_audit_repository),
    current_user: User = Depends(require_roles([Role.ADMIN])),
) -> LoginStatusResponse:
    """Admin-only: confirms the two-step verification password."""
    try:
        result = await use_case.submit_password(str(current_user.id), req.login_id, req.password)
    except TelegramLoginError as exc:
        await _audit_login(
            audit_repo, current_user, raw_req, "TG_LOGIN_FAILED", {"step": "password", "reason": exc.code}
        )
        raise _login_http_error(exc)
    return await _finish_login_step(audit_repo, current_user, raw_req, "password", result.value)


@router.delete("/login/{login_id}", response_model=LoginStatusResponse)
async def cancel_phone_login(
    login_id: str,
    use_case: TelegramPhoneLoginUseCase = Depends(get_phone_login_use_case),
    current_user: User = Depends(require_roles([Role.ADMIN])),
) -> LoginStatusResponse:
    """Admin-only: discards a pending login and closes its temporary Telegram connection."""
    await use_case.cancel(str(current_user.id), login_id)
    return LoginStatusResponse(status="cancelled")


@router.post("", response_model=TelegramAccountResponse, status_code=status.HTTP_201_CREATED)
async def save_credentials(
    req: TelegramCredentialsRequest,
    use_case: SaveTelegramCredentialsUseCase = Depends(get_save_credentials_use_case),
    login_use_case: TelegramPhoneLoginUseCase = Depends(get_phone_login_use_case),
    current_user: User = Depends(require_roles([Role.ADMIN])),
) -> TelegramAccountResponse:
    """Admin-only: Encrypts and persists Telegram MTProto API credentials in PostgreSQL.

    The session comes either pasted (`session_string`) or from a phone login authorized on the
    server (`login_id`), in which case it never reaches the browser.
    """
    session_string = req.session_string
    if req.login_id:
        if req.session_string:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"code": "invalid_input", "message": "Enviá login_id o session_string, no ambos."},
            )
        try:
            session_string = await login_use_case.consume_session(
                str(current_user.id), req.login_id, req.api_id, req.api_hash
            )
        except TelegramLoginError as exc:
            raise _login_http_error(exc)

    try:
        saved = await use_case.execute(
            name=req.name,
            api_id=req.api_id,
            api_hash=req.api_hash,
            phone=req.phone,
            session_string=session_string,
        )
        # Hot reload client pool with new account
        from backend.presentation.dependencies import refresh_telegram_client_pool
        await refresh_telegram_client_pool()

        return TelegramAccountResponse(
            id=saved.id or 1,
            name=saved.name,
            phone=saved.phone,
            api_id_masked=mask_credential(req.api_id),
            api_hash_masked="********************************",
            has_session=bool(session_string),
            is_active=saved.is_active,
            created_at=saved.created_at,
        )
    except Exception as e:
        logger.error(f"Error saving telegram credentials: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error cifrando y guardando las credenciales.",
        )


@router.get("", response_model=list[TelegramAccountResponse])
async def list_credentials(
    acc_repo: TelegramAccountRepositoryPort = Depends(get_account_repository),
    _: User = Depends(require_roles([Role.ADMIN])),
) -> list[TelegramAccountResponse]:
    """Admin-only: Retrieves configured accounts with strictly masked credentials."""
    accounts = await acc_repo.list_accounts()
    return [
        TelegramAccountResponse(
            id=acc.id or 1,
            name=acc.name,
            phone=acc.phone,
            api_id_masked="Cifrado en reposo (AES-256)",
            api_hash_masked="********************************",
            has_session=bool(acc.session_string_encrypted),
            is_active=acc.is_active,
            created_at=acc.created_at,
        )
        for acc in accounts
    ]


@router.delete("/{account_id}", status_code=status.HTTP_200_OK)
async def delete_credential(
    account_id: int,
    acc_repo: TelegramAccountRepositoryPort = Depends(get_account_repository),
    _: User = Depends(require_roles([Role.ADMIN])),
):
    """Admin-only: Deletes a Telegram account and removes it from the active client pool."""
    success = await acc_repo.delete_account(account_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Cuenta #{account_id} no encontrada.",
        )
    from backend.presentation.dependencies import get_telegram_client_pool
    pool = await get_telegram_client_pool()
    pool.remove_client(account_id)
    return {"status": "ok", "message": f"Cuenta #{account_id} eliminada exitosamente."}
