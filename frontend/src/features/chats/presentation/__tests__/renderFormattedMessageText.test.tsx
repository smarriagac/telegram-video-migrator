import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { renderFormattedMessageText } from "../components/renderFormattedMessageText";

const setup = (text: string, extra: { onHashtag?: (tag: string, id?: number) => void; onPermalink?: (url: string) => void } = {}) => {
  const onTelegram = vi.fn();
  render(
    <p>
      {renderFormattedMessageText(text, onTelegram, extra.onPermalink, extra.onHashtag, 42)}
    </p>
  );
  return { onTelegram };
};

describe("renderFormattedMessageText", () => {
  it("returns null for empty text", () => {
    expect(renderFormattedMessageText("", vi.fn())).toBeNull();
  });

  it("renders a t.me invite link as a button that reports the full URL", () => {
    const { onTelegram } = setup("join t.me/+abcdefgh12 now");
    fireEvent.click(screen.getByRole("button", { name: /t\.me\/\+abcdefgh12/ }));
    expect(onTelegram).toHaveBeenCalledWith("https://t.me/+abcdefgh12");
  });

  it("renders a message permalink as a jump button when a handler is given", () => {
    const onPermalink = vi.fn<(url: string) => void>();
    setup("see https://t.me/canalprueba/123", { onPermalink });
    const jump = screen.getByRole("button", { name: /t\.me\/canalprueba\/123/ });
    expect(jump).toHaveAttribute("title", expect.stringContaining("#123"));
    fireEvent.click(jump);
    expect(onPermalink).toHaveBeenCalledWith("https://t.me/canalprueba/123");
  });

  it("renders http links as external anchors", () => {
    setup("docs https://example.com/page");
    const link = screen.getByRole("link", { name: /example\.com/ });
    expect(link).toHaveAttribute("href", "https://example.com/page");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("makes hashtags clickable with the source message id", () => {
    const onHashtag = vi.fn<(tag: string, id?: number) => void>();
    setup("hola #pack gracias", { onHashtag });
    fireEvent.click(screen.getByRole("button", { name: "#pack" }));
    expect(onHashtag).toHaveBeenCalledWith("#pack", 42);
  });

  it("renders **bold** as strong text", () => {
    setup("esto es **importante** ok");
    expect(screen.getByText("importante").tagName).toBe("STRONG");
  });
});
