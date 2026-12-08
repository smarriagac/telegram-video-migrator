import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ChatListSidebar } from "../components/ChatListSidebar";
import type { Chat } from "../../domain/types";

vi.mock("@/shared/components/ui/chat-avatar", () => ({
  ChatAvatar: ({ title }: { title: string }) => <span data-testid="avatar">{title}</span>,
}));

const chat = (over: Partial<Chat>): Chat => ({
  id: 1,
  title: "Canal Uno",
  type: "channel",
  unread_count: 0,
  ...over,
});

const baseProps = () => ({
  chats: [
    chat({ id: 1, title: "Canal Uno", type: "channel", unread_count: 3, is_creator: true }),
    chat({ id: 2, title: "Grupo Dos", type: "group", can_post: false }),
    chat({ id: 3, title: "Ana", type: "user", is_admin: false }),
  ],
  filteredChats: [] as Chat[],
  activeChatId: null as number | null,
  accountId: null as number | null,
  searchFilter: "",
  categoryFilter: "all" as const,
  isLoadingDialogs: false,
  hasMoreDialogs: false,
  isLoadingMoreDialogs: false,
  isChatOpen: false,
  onSearchChange: vi.fn(),
  onCategoryChange: vi.fn(),
  onSelectChat: vi.fn(),
  onLoadMore: vi.fn(),
  onReload: vi.fn(),
});

describe("ChatListSidebar", () => {
  it("shows category counts computed from all chats and marks the active filter", () => {
    const props = { ...baseProps(), categoryFilter: "group" as const };
    render(<ChatListSidebar {...props} filteredChats={props.chats} />);
    expect(screen.getByRole("button", { name: /Todos \(3\)/ })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: /Canales \(1\)/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Grupos \(1\)/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Directos \(1\)/ })).toBeInTheDocument();
  });

  it("reports category and search changes", () => {
    const props = baseProps();
    render(<ChatListSidebar {...props} filteredChats={props.chats} />);
    fireEvent.click(screen.getByRole("button", { name: /Canales/ }));
    expect(props.onCategoryChange).toHaveBeenCalledWith("channel");
    fireEvent.change(screen.getByLabelText("Buscar chats"), { target: { value: "ana" } });
    expect(props.onSearchChange).toHaveBeenCalledWith("ana");
  });

  it("renders chat rows with unread count, ownership and read-only badges and selects on click", () => {
    const props = baseProps();
    render(<ChatListSidebar {...props} filteredChats={props.chats} activeChatId={1} />);
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("Canal Propio")).toBeInTheDocument();
    expect(screen.getByText("Solo Lectura")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Grupo Dos/ }));
    expect(props.onSelectChat).toHaveBeenCalledWith(2);
    expect(screen.getByRole("button", { name: /Canal Uno/ })).toHaveAttribute("aria-current", "true");
  });

  it("shows the empty message when nothing matches", () => {
    render(<ChatListSidebar {...baseProps()} />);
    expect(screen.getByText("No se encontraron conversaciones")).toBeInTheDocument();
  });

  it("offers load more only when there are more dialogs and reports clicks", () => {
    const props = { ...baseProps(), hasMoreDialogs: true };
    render(<ChatListSidebar {...props} filteredChats={props.chats} />);
    fireEvent.click(screen.getByRole("button", { name: /Cargar más conversaciones/ }));
    expect(props.onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("reloads from the footer", () => {
    const props = baseProps();
    render(<ChatListSidebar {...props} filteredChats={props.chats} />);
    fireEvent.click(screen.getByRole("button", { name: /Recargar/ }));
    expect(props.onReload).toHaveBeenCalledTimes(1);
  });
});
