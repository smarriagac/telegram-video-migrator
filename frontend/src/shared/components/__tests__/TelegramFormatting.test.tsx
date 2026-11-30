import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { FormatToolbar } from "../FormatToolbar";
import { TelegramFormattedText } from "../TelegramFormattedText";

describe("FormatToolbar", () => {
  it("exposes a labelled toolbar with one button per style", () => {
    render(<FormatToolbar onFormat={vi.fn()} />);
    expect(screen.getByRole("toolbar", { name: "Formato de texto" })).toBeInTheDocument();
    for (const name of ["Título", "Negrita", "Cursiva", "Tachado", "Código", "Enlace"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("reports the chosen style", () => {
    const onFormat = vi.fn();
    render(<FormatToolbar onFormat={onFormat} />);
    fireEvent.click(screen.getByRole("button", { name: "Negrita" }));
    fireEvent.click(screen.getByRole("button", { name: "Título" }));
    fireEvent.click(screen.getByRole("button", { name: "Enlace" }));
    expect(onFormat.mock.calls.map((c) => c[0])).toEqual(["bold", "heading", "link"]);
  });

  it("does not steal focus from the editor on mouse down", () => {
    render(<FormatToolbar onFormat={vi.fn()} />);
    const notPrevented = fireEvent.mouseDown(screen.getByRole("button", { name: "Negrita" }));
    expect(notPrevented).toBe(false);
  });

  it("can be disabled", () => {
    render(<FormatToolbar onFormat={vi.fn()} disabled />);
    expect(screen.getByRole("button", { name: "Negrita" })).toBeDisabled();
  });
});

describe("TelegramFormattedText", () => {
  it("renders each style with its semantic element", () => {
    const { container } = render(
      <TelegramFormattedText text="**a** __b__ ~~c~~ `d` [e](https://t.me/x)" />
    );
    expect(container.querySelector("strong")?.textContent).toBe("a");
    expect(container.querySelector("em")?.textContent).toBe("b");
    expect(container.querySelector("s")?.textContent).toBe("c");
    expect(container.querySelector("code")?.textContent).toBe("d");
    const link = screen.getByRole("link", { name: "e" });
    expect(link).toHaveAttribute("href", "https://t.me/x");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("hides the markers", () => {
    const { container } = render(<TelegramFormattedText text="**hola**" />);
    expect(container.textContent).toBe("hola");
  });

  it("delegates plain segments to renderPlain", () => {
    render(<TelegramFormattedText text="hola **x** fin" renderPlain={(t) => <i data-testid="plain">{t}</i>} />);
    expect(screen.getAllByTestId("plain").map((n) => n.textContent)).toEqual(["hola ", " fin"]);
  });

  it("renders nothing for empty text", () => {
    const { container } = render(<TelegramFormattedText text="" />);
    expect(container.textContent).toBe("");
  });

  it("never renders a clickable link for unsafe schemes", () => {
    render(<TelegramFormattedText text="[x](javascript:alert(1))" />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("x")).toBeInTheDocument();
  });

  it("allows http, https, tg and mailto links", () => {
    render(<TelegramFormattedText text="[a](tg://resolve?domain=x) [b](mailto:a@b.co) [c](http://x.io)" />);
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });
});
