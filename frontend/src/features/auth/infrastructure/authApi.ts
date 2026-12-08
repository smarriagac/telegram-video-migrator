import { AuthResponse, Role, TelegramAccountInfo, User } from "../domain/types";
import { PhoneLoginChallenge, PhoneLoginStatus, TelegramLoginError } from "../domain/telegramLogin";

/** FastAPI `detail` can be a string or a structured `{code, message}` object. */
function detailMessage(detail: unknown, fallback: string): string {
  if (typeof detail === "string" && detail) return detail;
  if (detail && typeof detail === "object" && typeof (detail as { message?: unknown }).message === "string") {
    return (detail as { message: string }).message;
  }
  return fallback;
}

async function loginError(res: Response): Promise<TelegramLoginError> {
  const body = await res.json().catch(() => ({}));
  const detail = body?.detail;
  if (detail && typeof detail === "object") {
    return new TelegramLoginError(detailMessage(detail, "No se pudo completar el inicio de sesión."), detail.code, {
      attemptsLeft: detail.attempts_left,
      retryAfter: detail.retry_after,
    });
  }
  return new TelegramLoginError(detailMessage(detail, "No se pudo completar el inicio de sesión. Reintentá."));
}

const jsonAuth = (token: string) => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${token}`,
});


export const authApi = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Error al iniciar sesión.");
    }
    return res.json();
  },

  async getMe(token: string): Promise<User> {
    const res = await fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error("Sesión inválida o expirada.");
    }
    return res.json();
  },

  async listUsers(token: string): Promise<User[]> {
    const res = await fetch("/api/auth/users", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      return [];
    }
    return res.json();
  },

  async createUser(
    token: string,
    payload: { email: string; password: string; role: Role }
  ): Promise<User> {
    const res = await fetch("/api/auth/users", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Error al registrar el usuario.");
    }
    return res.json();
  },

  async updateUser(
    token: string,
    userId: number,
    payload: { role?: Role; is_active?: boolean }
  ): Promise<User> {
    const res = await fetch(`/api/auth/users/${userId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Error al actualizar el usuario.");
    }
    return res.json();
  },

  async deleteUser(token: string, userId: number): Promise<void> {
    const res = await fetch(`/api/auth/users/${userId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Error al eliminar el usuario.");
    }
  },

  async saveTelegramCredentials(
    token: string,
    payload: {
      name: string;
      phone?: string;
      api_id: string;
      api_hash: string;
      session_string?: string;
      login_id?: string;
    }
  ): Promise<TelegramAccountInfo> {
    const res = await fetch("/api/settings/credentials", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(detailMessage(err.detail, "Error al guardar las credenciales."));
    }
    return res.json();
  },

  async startTelegramLogin(
    token: string,
    payload: { api_id: string; api_hash: string; phone: string }
  ): Promise<PhoneLoginChallenge> {
    const res = await fetch("/api/settings/credentials/login/start", {
      method: "POST",
      headers: jsonAuth(token),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw await loginError(res);
    return res.json();
  },

  async submitTelegramLoginCode(token: string, loginId: string, code: string): Promise<{ status: PhoneLoginStatus }> {
    const res = await fetch("/api/settings/credentials/login/code", {
      method: "POST",
      headers: jsonAuth(token),
      body: JSON.stringify({ login_id: loginId, code }),
    });
    if (!res.ok) throw await loginError(res);
    return res.json();
  },

  async submitTelegramLoginPassword(
    token: string,
    loginId: string,
    password: string
  ): Promise<{ status: PhoneLoginStatus }> {
    const res = await fetch("/api/settings/credentials/login/password", {
      method: "POST",
      headers: jsonAuth(token),
      body: JSON.stringify({ login_id: loginId, password }),
    });
    if (!res.ok) throw await loginError(res);
    return res.json();
  },

  async cancelTelegramLogin(token: string, loginId: string): Promise<void> {
    await fetch(`/api/settings/credentials/login/${encodeURIComponent(loginId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  async listTelegramAccounts(token: string): Promise<TelegramAccountInfo[]> {
    const res = await fetch("/api/settings/credentials", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      return [];
    }
    return res.json();
  },

  async deleteTelegramAccount(token: string, accountId: number): Promise<void> {
    const res = await fetch(`/api/settings/credentials/${accountId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Error al eliminar la cuenta de Telegram.");
    }
  },
};
