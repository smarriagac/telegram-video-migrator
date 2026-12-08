import { describe, it, expect } from "vitest";
import { validateApiId, validateApiHash, validatePhone, normalizePhone, buildSessionSnippet, maskSecret } from "../accountWizard";

describe("validateApiId", () => {
  it("accepts digits only", () => {
    expect(validateApiId("12345678")).toBeNull();
  });
  it("requires a value", () => {
    expect(validateApiId("   ")).toMatch(/obligatorio/i);
  });
  it("rejects anything that is not numeric (e.g. an autofilled email)", () => {
    expect(validateApiId("admin@telegramhub.local")).toMatch(/solo números/i);
    expect(validateApiId("12 34")).toMatch(/solo números/i);
  });
});

describe("validateApiHash", () => {
  const valid = "0123456789abcdef0123456789ABCDEF";
  it("accepts 32 hexadecimal characters", () => {
    expect(validateApiHash(valid)).toBeNull();
  });
  it("requires a value", () => {
    expect(validateApiHash("")).toMatch(/obligatorio/i);
  });
  it("rejects wrong length or non-hex characters", () => {
    expect(validateApiHash(valid.slice(0, 31))).toMatch(/32 caracteres/i);
    expect(validateApiHash(valid.replace("0", "z"))).toMatch(/32 caracteres/i);
  });
  it("ignores surrounding whitespace", () => {
    expect(validateApiHash(`  ${valid}\n`)).toBeNull();
  });
});

describe("buildSessionSnippet", () => {
  it("fills the user's credentials into a runnable Telethon script", () => {
    const code = buildSessionSnippet("123", "abc");
    expect(code).toContain("from telethon.sync import TelegramClient");
    expect(code).toContain("from telethon.sessions import StringSession");
    expect(code).toContain("api_id = 123");
    expect(code).toContain('api_hash = "abc"');
    expect(code).toContain("client.session.save()");
  });
  it("keeps readable placeholders when credentials are missing", () => {
    const code = buildSessionSnippet("", "");
    expect(code).toContain("api_id = TU_API_ID");
    expect(code).toContain('api_hash = "TU_API_HASH"');
  });
});

describe("maskSecret", () => {
  it("shows only the first and last characters", () => {
    expect(maskSecret("0123456789abcdef0123456789ABCDEF")).toBe("0123" + "•".repeat(24) + "CDEF");
  });
  it("fully masks short values", () => {
    expect(maskSecret("abc")).toBe("•••");
  });
  it("returns an empty string for empty input", () => {
    expect(maskSecret("")).toBe("");
  });
});

describe("phone helpers", () => {
  it("normalizes separators but keeps the plus sign and digits", () => {
    expect(normalizePhone("+54 (9) 11-1234.5678")).toBe("+5491112345678");
  });
  it("accepts international numbers", () => {
    expect(validatePhone("+54 9 11 1234-5678")).toBeNull();
  });
  it("requires a value", () => {
    expect(validatePhone("  ")).toMatch(/obligatorio/i);
  });
  it("requires the international format with a plus sign and 7 to 15 digits", () => {
    expect(validatePhone("5491112345678")).toMatch(/formato internacional/i);
    expect(validatePhone("+123")).toMatch(/formato internacional/i);
    expect(validatePhone("+54abc")).toMatch(/formato internacional/i);
    expect(validatePhone("+" + "1".repeat(16))).toMatch(/formato internacional/i);
  });
});
