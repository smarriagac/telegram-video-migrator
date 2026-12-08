import { describe, it, expect } from "vitest";
import { applyFormat, parseTelegramMarkdown, visibleLength } from "../telegramMarkdown";

describe("applyFormat", () => {
  it("wraps the selection and keeps it selected", () => {
    const r = applyFormat("hola mundo", 5, 10, "bold");
    expect(r.text).toBe("hola **mundo**");
    expect(r.text.slice(r.selectionStart, r.selectionEnd)).toBe("mundo");
  });

  it("uses the right markers for each style", () => {
    expect(applyFormat("x", 0, 1, "italic").text).toBe("__x__");
    expect(applyFormat("x", 0, 1, "strike").text).toBe("~~x~~");
    expect(applyFormat("x", 0, 1, "code").text).toBe("`x`");
    expect(applyFormat("x", 0, 1, "heading").text).toBe("**x**");
  });

  it("unwraps when the selection is already wrapped (toggle)", () => {
    const r = applyFormat("hola **mundo** fin", 7, 12, "bold");
    expect(r.text).toBe("hola mundo fin");
    expect(r.text.slice(r.selectionStart, r.selectionEnd)).toBe("mundo");
  });

  it("unwraps when the selection includes the markers", () => {
    const r = applyFormat("a **b** c", 2, 7, "bold");
    expect(r.text).toBe("a b c");
  });

  it("inserts a placeholder with no selection and selects it", () => {
    const r = applyFormat("hola ", 5, 5, "bold");
    expect(r.text).toBe("hola **texto**");
    expect(r.text.slice(r.selectionStart, r.selectionEnd)).toBe("texto");
  });

  it("builds a link around the selection and selects the URL placeholder", () => {
    const r = applyFormat("mira esto ahora", 5, 9, "link");
    expect(r.text).toBe("mira [esto](https://) ahora");
    expect(r.text.slice(r.selectionStart, r.selectionEnd)).toBe("https://");
  });

  it("builds a link with placeholders when nothing is selected", () => {
    const r = applyFormat("", 0, 0, "link");
    expect(r.text).toBe("[texto](https://)");
    expect(r.text.slice(r.selectionStart, r.selectionEnd)).toBe("https://");
  });

  it("does not toggle a link off", () => {
    const r = applyFormat("[a](https://x.com)", 1, 2, "link");
    expect(r.text).toContain("[a]");
    expect(r.text.length).toBeGreaterThan("[a](https://x.com)".length);
  });
});

describe("parseTelegramMarkdown", () => {
  it("returns plain text as a single segment", () => {
    expect(parseTelegramMarkdown("hola")).toEqual([{ type: "text", text: "hola" }]);
  });

  it("parses every supported style", () => {
    expect(parseTelegramMarkdown("**a** __b__ ~~c~~ `d`")).toEqual([
      { type: "bold", text: "a" },
      { type: "text", text: " " },
      { type: "italic", text: "b" },
      { type: "text", text: " " },
      { type: "strike", text: "c" },
      { type: "text", text: " " },
      { type: "code", text: "d" },
    ]);
  });

  it("parses links with their url", () => {
    expect(parseTelegramMarkdown("ver [Telegram](https://t.me/x) ya")).toEqual([
      { type: "text", text: "ver " },
      { type: "link", text: "Telegram", url: "https://t.me/x" },
      { type: "text", text: " ya" },
    ]);
  });

  it("leaves unmatched or empty markers as literal text", () => {
    expect(parseTelegramMarkdown("**sin cierre")).toEqual([{ type: "text", text: "**sin cierre" }]);
    expect(parseTelegramMarkdown("****")).toEqual([{ type: "text", text: "****" }]);
  });

  it("does not format inside code", () => {
    expect(parseTelegramMarkdown("`**no**`")).toEqual([{ type: "code", text: "**no**" }]);
  });

  it("keeps multi-line text and leading headings-as-bold", () => {
    expect(parseTelegramMarkdown("**Título**\ntexto")).toEqual([
      { type: "bold", text: "Título" },
      { type: "text", text: "\ntexto" },
    ]);
  });

  it("does not treat # as a heading (Telegram has none)", () => {
    expect(parseTelegramMarkdown("# Título")).toEqual([{ type: "text", text: "# Título" }]);
  });
});

describe("visibleLength", () => {
  it("counts the text a reader sees, not the markers", () => {
    expect(visibleLength("**hola** __mundo__")).toBe("hola mundo".length);
    expect(visibleLength("[Telegram](https://t.me/x)")).toBe("Telegram".length);
    expect(visibleLength("`a`")).toBe(1);
  });

  it("counts plain and unmatched text as is", () => {
    expect(visibleLength("hola")).toBe(4);
    expect(visibleLength("**x")).toBe(3);
    expect(visibleLength("")).toBe(0);
  });
});
