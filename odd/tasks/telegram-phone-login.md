# Feature: Telegram phone-code login inside the app
Replace the external Telethon script with an in-app login (phone -> code -> optional 2FA) that produces the session on the server. Branch: feat/telegram-phone-login (off feat/account-connection-wizard). Delivery strategy: ask-on-risk. Runner: pytest in the backend container (backend/ is a bind mount), vitest for the frontend.

## Specs
- S1: "esta parte no se puede hacer en la misma interfaz ?" (generating the session string from the account wizard, step "Sesión")
- S2: "con código por teléfono" (login method chosen by the user, over QR)
- S3 (assumption): the session string never reaches the browser. The server keeps the authorized session in an in-memory pending login (TTL, owner-bound, one-time); the existing save endpoint accepts `login_id` instead of `session_string`. The script/paste path stays as an advanced alternative.
- S4 (assumption, security): ADMIN only; the code, the 2FA password and the session are never logged, audited or returned; wrong code/password attempts are limited; code requests are rate limited per user; pending logins expire; audit actions TG_LOGIN_CODE_SENT / TG_LOGIN_SUCCESS / TG_LOGIN_FAILED carry only a masked phone, the user and the IP.

## Tasks
- [x] T1 (S3,S4) [36 tests with T2, RED->GREEN]: domain port + exceptions + Telethon adapter with TTL store, attempt and rate limits (tests first, fake Telethon client)
- [x] T2 (S1,S2,S4): use case (input validation and normalization) + dependency wiring
- [x] T3 (S1-S4) [23 router tests, RED->GREEN; 6 pre-existing credential/RBAC tests still pass]: router endpoints start/code/password/cancel + `login_id` on save + audit (tests first with ASGITransport and overrides)
- [x] T4 (S1,S2) [wizard 25 tests, authApi 7 tests, phone helpers; full suite 260]: frontend api + wizard step "Sesión" with phone method (code, 2FA), script as advanced alternative
- [x] T5 (S4): independent verification (high risk item 2: auth/credentials) — verifier: 2 blockers fixed (B1, B2); native review (lenses risk, resilience, reliability, user-consented) APPROVED and acknowledged (lineage review-95abe5888ec6a2a7, authority burned), 9 non-blocking advisories

## Log
- L1: "esta parte no se puede hacer en la misma interfaz ?"
- L2: "con código por teléfono" (answer to: login by code or QR)
- L3: Explorer map: SaveTelegramCredentialsUseCase always creates a new account (no tenant_id); configure_telegram_client overwrites a global singleton, so the login client must be a throwaway TelegramClient(StringSession(), ...); no HTTP rate limiter or TTL helper exists; router tests use httpx ASGITransport + dependency_overrides; conftest cleans only 'Cuenta Test%' rows.
- L4: Backend done: 59 new tests pass in the container (pytest on the bind-mounted backend). Design notes: LoginNotFound is used for unknown, expired and foreign ids (no existence leak); a wrong consume (api mismatch) does not burn the session; starting again replaces the previous pending login of that user; rate limit 5 starts / 10 min per user; 5 wrong code/password attempts lock the login; TTL 10 min; audit keeps only a masked phone, user and IP.
- L5: Frontend done. Wizard order is now API -> Identificación -> Sesión (phone method default, script as advanced) -> Revisar. The pending login is discarded on: change number, API credential edits, wizard unmount. saveTelegramCredentials no longer prints "[object Object]" for structured errors.
- L6: Independent verifier (full spec, adversarial probes, working tree untouched): S1-S3 met, S4 partial. BLOCKERS: B1 unexpected Telethon errors on /login/code and /login/password (e.g. PhoneNumberUnoccupiedError, ConnectionError) escaped as HTTP 500, left the login pending and unaudited; B2 cancel/restart/TTL purge during sign_in caused AttributeError (500) and could orphan an authorized Telegram session. FIXED in one batch: error mapping to LoginFailed/InvalidLoginInput with the login discarded; local client reference + orphan discard (log_out + disconnect) when the login was dropped mid sign_in; per-owner lock on start (no more N pending logins); CancelledError closes the client; ASCII-only digits in phone, code and API ID (a superscript API ID crashed int()). 75 backend tests pass.
- L7: Advisories NOT fixed (documented): the session is consumed before it is persisted, so a database failure on save forces a new login; _starts keys and expired entries linger until the next request; no Telegram-side log out when a login merely expires; the phone saved with the account is not compared with the phone used to log in (labelling only, same as pasting a session); login_id appears in the DELETE URL (owner-bound).
- L8: Native review APPROVED on candidate sha256:c4a6df1c... (base e419b80, head cd270c3). Nothing blocking; the 9 advisory findings are follow-ups, not a reason to re-review:
  - Session lifecycle on Telegram: an AUTHORIZED login that is dropped (TTL, "Usar otro número", a new start) leaves a live authorization on the account because only disconnect is called, never log_out (R1-001, R3, R4-003). Also the 10 min TTL is not extended after authorization, so a slow admin gets 404 on save.
  - Consume before persist: if the save fails (DB, encryption, pool refresh) the session is lost and the user logs in again (R3, R4-002). Fix idea: peek, persist, then discard.
  - start() maps any unexpected failure (outage, timeout) to InvalidLoginInput (HTTP 400) and logs nothing, so an outage looks like a user error (R4-001).
  - Pending logins live in a per-process singleton: several workers/replicas give intermittent 404 and a restart drops in-flight logins (R4-004).
  - Wizard: LOGIN_RESET_CODES misses login_failed and invalid_input, leaving a dead login_id in the code step (R3); a start response arriving after unmount or after API credentials changed is applied unconditionally (R3 stale-start).

## Follow-up from real use
- S5: "quedo pendiente porque ?" (an account was linked with "Sesión pendiente"). Verified cause: the account has 2FA; /login/code returned 200 (password_required, no TG_LOGIN_SUCCESS), /login/password was never called, and POST /settings/credentials saved the account without login_id. Next stayed enabled and the only hint was a dismissible amber note.
- [x] T6 (S5): the wizard says exactly what is missing per phase (code / 2FA password), asks for confirmation (ConfirmDialog) before leaving the Session step with the sign-in unfinished and before linking without a session, and discards the unfinished login on the server when the account is linked without a session. 9 new tests, RED->GREEN; 269 frontend tests pass. Frontend only.
- L9: Note: the existing account "Cuenta Secundaria" has no session; there is no "add session to an existing account" action, so the user must delete and link it again.
