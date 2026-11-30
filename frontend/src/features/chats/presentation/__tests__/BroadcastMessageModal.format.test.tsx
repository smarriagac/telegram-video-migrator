import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BroadcastMessageModal, type BroadcastTargetItem } from "../components/BroadcastMessageModal";

vi.mock("@/shared/components/ui/chat-avatar", () => ({
  ChatAvatar: ({ title }: { title: string }) => <span>{title}</span>,
}));

const targets = [
  { id: 1, title: "Canal Uno", type: "channel", can_post: true },
] as unknown as BroadcastTargetItem[];

const renderModal = () =>
  render(<BroadcastMessageModal isOpen onClose={vi.fn()} availableTargets={targets} defaultAccountId={null} />);

const editor = () => screen.getByPlaceholderText(/Escribí aquí el mensaje/) as HTMLTextAreaElement;

const type = (value: string) => fireEvent.change(editor(), { target: { value } });
const select = (start: number, end: number) => {
  editor().focus();
  editor().setSelectionRange(start, end);
};

describe("BroadcastMessageModal formatting", () => {
  it("shows the formatting toolbar above the editor", () => {
    renderModal();
    expect(screen.getByRole("toolbar", { name: "Formato de texto" })).toBeInTheDocument();
  });

  it("wraps the selected text in bold and keeps it selected", async () => {
    renderModal();
    type("hola mundo");
    select(5, 10);
    fireEvent.click(screen.getByRole("button", { name: "Negrita" }));
    expect(editor().value).toBe("hola **mundo**");
    await waitFor(() => {
      expect(editor().selectionStart).toBe(7);
      expect(editor().selectionEnd).toBe(12);
    });
  });

  it("toggles bold off when applied twice", async () => {
    renderModal();
    type("hola mundo");
    select(5, 10);
    fireEvent.click(screen.getByRole("button", { name: "Negrita" }));
    await waitFor(() => expect(editor().selectionStart).toBe(7));
    fireEvent.click(screen.getByRole("button", { name: "Negrita" }));
    expect(editor().value).toBe("hola mundo");
  });

  it("turns a selection into a link with the URL ready to type", async () => {
    renderModal();
    type("mira esto");
    select(5, 9);
    fireEvent.click(screen.getByRole("button", { name: "Enlace" }));
    expect(editor().value).toBe("mira [esto](https://)");
    await waitFor(() =>
      expect(editor().value.slice(editor().selectionStart, editor().selectionEnd)).toBe("https://")
    );
  });

  it("renders the formatting in the live Telegram simulator without the markers", () => {
    renderModal();
    type("**Oferta** de __hoy__");
    const bold = screen.getByText("Oferta");
    expect(bold.tagName).toBe("STRONG");
    expect(screen.getByText("hoy").tagName).toBe("EM");
  });

  it("counts visible characters, not the markers", () => {
    renderModal();
    type("**hola**");
    expect(screen.getByText(/^4 \/ 4096 chars$/)).toBeInTheDocument();
  });
});
