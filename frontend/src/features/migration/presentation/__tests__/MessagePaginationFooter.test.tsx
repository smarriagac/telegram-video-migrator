import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MessagePaginationFooter, type MessagePaginationFooterProps } from "../components/MessagePaginationFooter";

const make = (over: Partial<MessagePaginationFooterProps> = {}): MessagePaginationFooterProps => ({
  shownCount: 3400,
  loadedCount: 3400,
  isLoadingMore: false,
  isLoadingAll: false,
  onLoadMore: vi.fn(),
  onLoadAll: vi.fn(),
  onCancelLoadAll: vi.fn(),
  ...over,
});

describe("MessagePaginationFooter", () => {
  it("shows how many messages are displayed and loaded", () => {
    render(<MessagePaginationFooter {...make({ shownCount: 120, loadedCount: 3400 })} />);
    expect(screen.getByText(/Mostrando 120 mensajes \(cargados 3400 de este canal\)/)).toBeInTheDocument();
  });

  it("loads one more page with 'Cargar más'", () => {
    const props = make();
    render(<MessagePaginationFooter {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /Cargar más mensajes \(\+100\)/ }));
    expect(props.onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("offers 'Cargar todo' next to it", () => {
    const props = make();
    render(<MessagePaginationFooter {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /Cargar todo/ }));
    expect(props.onLoadAll).toHaveBeenCalledTimes(1);
    expect(props.onLoadMore).not.toHaveBeenCalled();
  });

  it("disables both while a single page is loading", () => {
    render(<MessagePaginationFooter {...make({ isLoadingMore: true })} />);
    expect(screen.getByRole("button", { name: /Cargando más mensajes/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Cargar todo/ })).toBeDisabled();
  });

  it("while loading everything shows live progress and a stop button instead of the load buttons", () => {
    const props = make({ isLoadingAll: true, isLoadingMore: true, loadedCount: 4200 });
    render(<MessagePaginationFooter {...props} />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(/Cargando todo/);
    expect(status).toHaveTextContent("4200");
    expect(screen.queryByRole("button", { name: /Cargar más mensajes/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cargar todo/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Detener/ }));
    expect(props.onCancelLoadAll).toHaveBeenCalledTimes(1);
  });

  it("announces progress politely to assistive technology", () => {
    render(<MessagePaginationFooter {...make({ isLoadingAll: true })} />);
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });
});
