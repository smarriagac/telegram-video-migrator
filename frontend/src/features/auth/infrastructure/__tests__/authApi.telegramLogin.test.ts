import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { authApi } from "../authApi";
import { TelegramLoginError } from "../../domain/telegramLogin";

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("authApi phone login", () => {
  it("starts a login with the bearer token and returns the opaque challenge", async () => {
    fetchMock.mockResolvedValue(json(200, { login_id: "abc", expires_in: 600 }));
    const out = await authApi.startTelegramLogin("tok", { api_id: "1", api_hash: "h", phone: "+5491112345678" });
    expect(out).toEqual({ login_id: "abc", expires_in: 600 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/settings/credentials/login/start");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toEqual({ api_id: "1", api_hash: "h", phone: "+5491112345678" });
  });

  it("submits the code and the 2FA password to their endpoints", async () => {
    fetchMock.mockResolvedValue(json(200, { status: "password_required" }));
    expect(await authApi.submitTelegramLoginCode("tok", "abc", "12345")).toEqual({ status: "password_required" });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/settings/credentials/login/code");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ login_id: "abc", code: "12345" });

    fetchMock.mockResolvedValue(json(200, { status: "authorized" }));
    await authApi.submitTelegramLoginPassword("tok", "abc", "pw");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/settings/credentials/login/password");
  });

  it("cancels a pending login", async () => {
    fetchMock.mockResolvedValue(json(200, { status: "cancelled" }));
    await authApi.cancelTelegramLogin("tok", "a/b");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/settings/credentials/login/a%2Fb");
    expect(init.method).toBe("DELETE");
  });

  it("turns structured server errors into TelegramLoginError with code, attempts and retry-after", async () => {
    fetchMock.mockResolvedValue(
      json(400, { detail: { code: "invalid_code", message: "Código incorrecto", attempts_left: 3 } })
    );
    const err = await authApi.submitTelegramLoginCode("tok", "abc", "1").catch((e) => e);
    expect(err).toBeInstanceOf(TelegramLoginError);
    expect(err).toMatchObject({ code: "invalid_code", message: "Código incorrecto", attemptsLeft: 3 });

    fetchMock.mockResolvedValue(
      json(429, { detail: { code: "rate_limited", message: "Esperá", retry_after: 42 } }, { "Retry-After": "42" })
    );
    const limited = await authApi.startTelegramLogin("tok", { api_id: "1", api_hash: "h", phone: "+1" }).catch((e) => e);
    expect(limited).toMatchObject({ code: "rate_limited", retryAfter: 42 });
  });

  it("falls back to a readable message when the server error is not structured", async () => {
    fetchMock.mockResolvedValue(new Response("boom", { status: 500 }));
    const err = await authApi.startTelegramLogin("tok", { api_id: "1", api_hash: "h", phone: "+1" }).catch((e) => e);
    expect(err).toBeInstanceOf(TelegramLoginError);
    expect(err.code).toBe("unknown");
    expect(err.message).not.toBe("");
  });
});

describe("authApi.saveTelegramCredentials with structured errors", () => {
  it("never prints [object Object] for a structured detail", async () => {
    fetchMock.mockResolvedValue(
      json(404, { detail: { code: "login_not_found", message: "El inicio de sesión no existe o expiró." } })
    );
    const err = await authApi
      .saveTelegramCredentials("tok", { name: "n", api_id: "1", api_hash: "h", login_id: "x" })
      .catch((e) => e);
    expect(err.message).toBe("El inicio de sesión no existe o expiró.");
  });

  it("sends login_id in the payload", async () => {
    fetchMock.mockResolvedValue(json(201, { id: 1 }));
    await authApi.saveTelegramCredentials("tok", { name: "n", api_id: "1", api_hash: "h", login_id: "x" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).login_id).toBe("x");
  });
});
