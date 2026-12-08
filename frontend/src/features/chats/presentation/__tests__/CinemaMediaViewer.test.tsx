import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { CinemaMediaViewer, type CinemaMediaViewerProps } from "../components/CinemaMediaViewer";
import type { Chat, Message } from "../../domain/types";

const chat = (over: Partial<Chat> = {}): Chat => ({
  id: 50,
  title: "Canal",
  type: "channel",
  unread_count: 0,
  ...over,
});
const msg = (over: Partial<Message> = {}): Message => ({
  id: 11,
  chat_id: 50,
  sender_id: 1,
  sender_name: "x",
  text: "pie de foto",
  date: "2026-01-02",
  is_outgoing: false,
  media_type: "photo",
  ...over,
});
const make = (over: Partial<CinemaMediaViewerProps> = {}): CinemaMediaViewerProps => ({
  msg: msg(),
  chat: chat(),
  accountId: null,
  index: 1,
  total: 3,
  hasPrev: true,
  hasNext: true,
  isSelected: false,
  onPrev: vi.fn(),
  onNext: vi.fn(),
  onClose: vi.fn(),
  onToggleSelect: vi.fn(),
  ...over,
});

describe("CinemaMediaViewer", () => {
  it("shows message id, media type, position counter, date and caption", () => {
    render(<CinemaMediaViewer {...make()} />);
    expect(screen.getByText(/#11/)).toBeInTheDocument();
    expect(screen.getByText("photo")).toBeInTheDocument();
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
    expect(screen.getByText("2026-01-02")).toBeInTheDocument();
    expect(screen.getByText("pie de foto")).toBeInTheDocument();
  });

  it("renders an image from the thumbnail endpoint with the account id", () => {
    render(<CinemaMediaViewer {...make({ accountId: 8 })} />);
    expect(screen.getByAltText("Vista previa de imagen")).toHaveAttribute(
      "src",
      "/api/dialogs/50/messages/11/thumbnail?account_id=8"
    );
  });

  it("renders a video player for videos", () => {
    const { baseElement } = render(<CinemaMediaViewer {...make({ msg: msg({ media_type: "video" }) })} />);
    const video = baseElement.querySelector("video") as HTMLVideoElement;
    expect(video.getAttribute("src")).toBe("/api/dialogs/50/messages/11/video");
    expect(video.getAttribute("poster")).toBe("/api/dialogs/50/messages/11/thumbnail");
  });

  it("navigates with the chevrons only when available", () => {
    const p = make();
    const { rerender } = render(<CinemaMediaViewer {...p} />);
    fireEvent.click(screen.getByRole("button", { name: /Elemento anterior/ }));
    fireEvent.click(screen.getByRole("button", { name: /Siguiente elemento/ }));
    expect(p.onPrev).toHaveBeenCalledTimes(1);
    expect(p.onNext).toHaveBeenCalledTimes(1);
    rerender(<CinemaMediaViewer {...p} hasPrev={false} hasNext={false} />);
    expect(screen.queryByRole("button", { name: /Elemento anterior/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Siguiente elemento/ })).not.toBeInTheDocument();
  });

  it("closes from the close button and the backdrop but not from inside the stage", () => {
    const p = make();
    const { baseElement } = render(<CinemaMediaViewer {...p} />);
    fireEvent.click(screen.getByRole("button", { name: /Cerrar visor/ }));
    expect(p.onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByAltText("Vista previa de imagen"));
    expect(p.onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(baseElement.querySelector(".fixed") as HTMLElement);
    expect(p.onClose).toHaveBeenCalledTimes(2);
  });

  it("supports keyboard: Escape closes, arrows navigate when possible", () => {
    const p = make({ hasPrev: false });
    render(<CinemaMediaViewer {...p} />);
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(p.onPrev).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(p.onNext).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(p.onClose).toHaveBeenCalledTimes(1);
  });

  it("removes the keyboard listener on unmount", () => {
    const p = make();
    const { unmount } = render(<CinemaMediaViewer {...p} />);
    unmount();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(p.onClose).not.toHaveBeenCalled();
  });

  it("offers selection only to creators or admins and reflects the state", () => {
    const p = make();
    const { rerender } = render(<CinemaMediaViewer {...p} />);
    expect(screen.queryByRole("button", { name: /Seleccionar|Desmarcar/ })).not.toBeInTheDocument();
    rerender(<CinemaMediaViewer {...p} chat={chat({ is_admin: true })} />);
    fireEvent.click(screen.getByRole("button", { name: /Seleccionar/ }));
    expect(p.onToggleSelect).toHaveBeenCalledWith(11);
    rerender(<CinemaMediaViewer {...p} chat={chat({ is_creator: true })} isSelected />);
    expect(screen.getByRole("button", { name: /Desmarcar/ })).toBeInTheDocument();
  });

  it("shows a placeholder when the media has no date", () => {
    render(<CinemaMediaViewer {...make({ msg: msg({ date: "", text: "" }) })} />);
    expect(screen.getByText("Multimedia sin texto")).toBeInTheDocument();
  });
});
