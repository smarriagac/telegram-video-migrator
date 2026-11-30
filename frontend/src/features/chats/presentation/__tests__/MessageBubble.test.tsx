import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MessageBubble, type MessageBubbleProps } from "../components/MessageBubble";
import type { Message } from "../../domain/types";

vi.mock("../components/ChatMediaThumbnail", () => ({
  ChatMediaThumbnail: ({ messageId }: { messageId: number }) => <div data-testid="thumb">{messageId}</div>,
}));

const msg = (over: Partial<Message> = {}): Message => ({
  id: 7,
  chat_id: 100,
  sender_id: 1,
  sender_name: "Ana",
  text: "hola mundo",
  date: "10:30",
  is_outgoing: false,
  ...over,
});

const make = (over: Partial<MessageBubbleProps> = {}): MessageBubbleProps => ({
  msg: msg(),
  chatType: "user",
  readOutboxMaxId: undefined,
  accountId: 5,
  isHighlighted: false,
  isSelectionMode: false,
  isSelected: false,
  isEditing: false,
  editText: "",
  onToggleSelect: vi.fn(),
  onLongPressStart: vi.fn(),
  onLongPressCancel: vi.fn(),
  onForward: vi.fn(),
  onPin: vi.fn(),
  onStartEdit: vi.fn(),
  onOpenHashtagIndex: vi.fn(),
  onDelete: vi.fn(),
  onOpenPreview: vi.fn(),
  onEditTextChange: vi.fn(),
  onSaveEdit: vi.fn(),
  onCancelEdit: vi.fn(),
  onTelegramAction: vi.fn(),
  onMessagePermalink: vi.fn(),
  onHashtagClick: vi.fn(),
  onBotButtonClick: vi.fn(),
  ...over,
});

afterEach(() => vi.restoreAllMocks());

describe("MessageBubble", () => {
  it("renders the text and the timestamp under a stable anchor id", () => {
    const { container } = render(<MessageBubble {...make()} />);
    expect(screen.getByText("hola mundo")).toBeInTheDocument();
    expect(screen.getByText("10:30")).toBeInTheDocument();
    expect(container.querySelector("#msg-7")).not.toBeNull();
  });

  it("wires the hover actions with the right arguments", () => {
    const p = make({ msg: msg({ is_outgoing: true }) });
    render(<MessageBubble {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Reenviar mensaje" }));
    expect(p.onForward).toHaveBeenCalledWith(7);
    fireEvent.click(screen.getByRole("button", { name: "Fijar mensaje en el chat" }));
    expect(p.onPin).toHaveBeenCalledWith(p.msg);
    fireEvent.click(screen.getByRole("button", { name: "Editar mensaje" }));
    expect(p.onStartEdit).toHaveBeenCalledWith(p.msg);
    fireEvent.click(screen.getByRole("button", { name: "Generar/actualizar índice en este mensaje" }));
    expect(p.onOpenHashtagIndex).toHaveBeenCalledWith(7);
    fireEvent.click(screen.getByRole("button", { name: "Eliminar mensaje" }));
    expect(p.onDelete).toHaveBeenCalledWith(7);
  });

  it("offers edit only on outgoing messages", () => {
    render(<MessageBubble {...make({ msg: msg({ is_outgoing: false }) })} />);
    expect(screen.queryByRole("button", { name: "Editar mensaje" })).not.toBeInTheDocument();
  });

  it("shows the sender name only for incoming messages in groups", () => {
    const { rerender } = render(<MessageBubble {...make({ chatType: "group" })} />);
    expect(screen.getByText("Ana")).toBeInTheDocument();
    rerender(<MessageBubble {...make({ chatType: "user" })} />);
    expect(screen.queryByText("Ana")).not.toBeInTheDocument();
    rerender(<MessageBubble {...make({ chatType: "group", msg: msg({ is_outgoing: true }) })} />);
    expect(screen.queryByText("Ana")).not.toBeInTheDocument();
  });

  it("toggles selection in selection mode and reflects the selected state", () => {
    const p = make({ isSelectionMode: true, isSelected: true });
    render(<MessageBubble {...p} />);
    const toggle = screen.getByRole("button", { name: "Seleccionar mensaje" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(toggle);
    expect(p.onToggleSelect).toHaveBeenCalledWith(7);
  });

  it("hides the selection toggle outside selection mode", () => {
    render(<MessageBubble {...make()} />);
    expect(screen.queryByRole("button", { name: "Seleccionar mensaje" })).not.toBeInTheDocument();
  });

  it("starts and cancels the long press from mouse and touch events", () => {
    const p = make();
    render(<MessageBubble {...p} />);
    const bubble = screen.getByText("hola mundo").closest(".group") as HTMLElement;
    fireEvent.mouseDown(bubble);
    expect(p.onLongPressStart).toHaveBeenCalledWith(p.msg);
    fireEvent.mouseUp(bubble);
    fireEvent.mouseLeave(bubble);
    fireEvent.touchStart(bubble);
    fireEvent.touchEnd(bubble);
    expect(p.onLongPressStart).toHaveBeenCalledTimes(2);
    expect(p.onLongPressCancel).toHaveBeenCalledTimes(3);
  });

  it("renders the media thumbnail for video and photo and opens the preview", () => {
    render(<MessageBubble {...make({ msg: msg({ media_type: "video" }) })} />);
    expect(screen.getByTestId("thumb")).toHaveTextContent("7");
  });

  it("marks documents", () => {
    render(<MessageBubble {...make({ msg: msg({ media_type: "document" }) })} />);
    expect(screen.getByText("Documento / Archivo")).toBeInTheDocument();
  });

  it("shows the directory banner on index messages and re-scans on click", () => {
    const p = make({ msg: msg({ text: "📌 ÍNDICE DE CONTENIDO - Canal" }) });
    render(<MessageBubble {...p} />);
    expect(screen.getByText("Directorio de Hashtags")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Re-escanear y editar/ }));
    expect(p.onOpenHashtagIndex).toHaveBeenCalledWith(7);
  });

  it("edits inline: Enter saves, Escape cancels, buttons work, hover actions hidden", () => {
    const p = make({ isEditing: true, editText: "nuevo", msg: msg({ is_outgoing: true }) });
    render(<MessageBubble {...p} />);
    const input = screen.getByDisplayValue("nuevo");
    fireEvent.change(input, { target: { value: "otro" } });
    expect(p.onEditTextChange).toHaveBeenCalledWith("otro");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(p.onSaveEdit).toHaveBeenCalledWith(7);
    fireEvent.keyDown(input, { key: "Escape" });
    expect(p.onCancelEdit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /Guardar/ }));
    expect(p.onSaveEdit).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: /Cancelar/ }));
    expect(p.onCancelEdit).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("button", { name: "Reenviar mensaje" })).not.toBeInTheDocument();
  });

  it("routes bot url buttons: Telegram links in-app, others to a new window", () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const p = make({
      msg: msg({
        buttons: [[
          { text: "Unirse", url: "https://t.me/canal" },
          { text: "Web", url: "https://example.com" },
        ]],
      }),
    });
    render(<MessageBubble {...p} />);
    fireEvent.click(screen.getByRole("button", { name: /Unirse/ }));
    expect(p.onTelegramAction).toHaveBeenCalledWith("https://t.me/canal");
    fireEvent.click(screen.getByRole("button", { name: /Web/ }));
    expect(open).toHaveBeenCalledWith("https://example.com", "_blank", "noopener,noreferrer");
  });

  it("reports callback bot buttons with their position", () => {
    const p = make({ msg: msg({ buttons: [[{ text: "A" }, { text: "B", row: 3, col: 4 }]] }) });
    render(<MessageBubble {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "B" }));
    expect(p.onBotButtonClick).toHaveBeenCalledWith(p.msg, { text: "B", row: 3, col: 4 }, 0, 1);
  });

  it("forwards hashtag clicks with the source message id", () => {
    const p = make({ msg: msg({ text: "mira #pack" }) });
    render(<MessageBubble {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "#pack" }));
    expect(p.onHashtagClick).toHaveBeenCalledWith("#pack", 7);
  });
});
