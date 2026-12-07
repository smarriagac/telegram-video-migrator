/** Contract of the in-app Telegram phone login (the session never reaches the browser). */

export type PhoneLoginStatus = "authorized" | "password_required";

export interface PhoneLoginChallenge {
  login_id: string;
  expires_in: number;
}

export interface PhoneLoginApi {
  start(payload: { api_id: string; api_hash: string; phone: string }): Promise<PhoneLoginChallenge>;
  submitCode(loginId: string, code: string): Promise<{ status: PhoneLoginStatus }>;
  submitPassword(loginId: string, password: string): Promise<{ status: PhoneLoginStatus }>;
  cancel(loginId: string): Promise<void>;
}

/** `code` is the stable server reason (invalid_code, code_expired, too_many_attempts, rate_limited, ...). */
export class TelegramLoginError extends Error {
  code: string;
  attemptsLeft?: number;
  retryAfter?: number;

  constructor(message: string, code = "unknown", extra: { attemptsLeft?: number; retryAfter?: number } = {}) {
    super(message);
    this.name = "TelegramLoginError";
    this.code = code;
    this.attemptsLeft = extra.attemptsLeft;
    this.retryAfter = extra.retryAfter;
  }
}
