/**
 * Helpers for the "connect a Telegram account" wizard.
 * The backend has no in-app login: an account connects with API ID + API Hash and a
 * session string generated outside the app (see buildSessionSnippet).
 */

export const MY_TELEGRAM_APPS_URL = "https://my.telegram.org/apps";

export function normalizePhone(value: string): string {
  return value.replace(/[\s\-().]/g, "");
}

export function validatePhone(value: string): string | null {
  const v = normalizePhone(value);
  if (!v) return "El teléfono es obligatorio para recibir el código.";
  if (!/^\+\d{7,15}$/.test(v)) return "Usá formato internacional con +, por ejemplo +5491112345678.";
  return null;
}

export function validateApiId(value: string): string | null {
  const v = value.trim();
  if (!v) return "El API ID es obligatorio.";
  if (!/^\d+$/.test(v)) return "El API ID son solo números (por ejemplo 12345678).";
  return null;
}

export function validateApiHash(value: string): string | null {
  const v = value.trim();
  if (!v) return "El API Hash es obligatorio.";
  if (!/^[a-f0-9]{32}$/i.test(v)) return "El API Hash tiene 32 caracteres hexadecimales (0-9 y a-f).";
  return null;
}

export function buildSessionSnippet(apiId: string, apiHash: string): string {
  const id = apiId.trim() || "TU_API_ID";
  const hash = apiHash.trim() || "TU_API_HASH";
  return [
    "# pip install telethon",
    "from telethon.sync import TelegramClient",
    "from telethon.sessions import StringSession",
    "",
    `api_id = ${id}`,
    `api_hash = "${hash}"`,
    "",
    "# Te pedirá tu teléfono, el código que llega a Telegram y tu contraseña 2FA si la tenés.",
    "with TelegramClient(StringSession(), api_id, api_hash) as client:",
    "    print(client.session.save())",
  ].join("\n");
}

export function maskSecret(value: string): string {
  if (!value) return "";
  if (value.length <= 8) return "•".repeat(value.length);
  return `${value.slice(0, 4)}${"•".repeat(value.length - 8)}${value.slice(-4)}`;
}
