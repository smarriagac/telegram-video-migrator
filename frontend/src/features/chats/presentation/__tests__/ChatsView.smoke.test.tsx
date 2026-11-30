import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { ChatsView } from "../ChatsView";
import { useChatStore } from "../../application/useChatStore";
import { useChatUiStore } from "../../application/useChatUiStore";
import type { Chat, Message } from "../../domain/types";

vi.mock("@/shared/components/ui/chat-avatar", () => ({
  ChatAvatar: ({ title }: { title: string }) => <span>{title}</span>,
}));
vi.mock("../components/ChatMediaThumbnail", () => ({
  ChatMediaThumbnail: () => <div data-testid="thumb" />,
}));
vi.mock("../../infrastructure/chatApi", () => ({
  chatApi: {
    fetchMessages: vi.fn().mockResolvedValue([]),
    fetchPinnedMessage: vi.fn().mockResolvedValue(null),
    getPinnedMessage: vi.fn().mockResolvedValue(null),
  },
}));
vi.mock("@/features/channels/infrastructure/channelApi", () => ({
  channelApi: {
    listManagedChannels: vi.fn().mockResolvedValue([]),
    listMemberships: vi.fn().mockResolvedValue([]),
    getUserMemberships: vi.fn().mockResolvedValue([]),
  },
}));

const chat: Chat = {
  id: 100,
  title: "Canal Uno",
  type: "channel",
  unread_count: 0,
  can_post: true,
  is_admin: true,
};
const other: Chat = { id: 200, title: "Grupo Dos", type: "group", unread_count: 2 };
const message: Message = {
  id: 1,
  chat_id: 100,
  sender_id: 9,
  sender_name: "Ana",
  text: "hola desde el smoke test",
  date: "10:00",
  is_outgoing: true,
};

const seedStore = () =>
  useChatStore.setState({
    chats: [chat, other],
    activeChatId: 100,
    messages: { 100: [message] },
    isLoadingDialogs: false,
    isLoadingMessages: false,
    hasMoreDialogs: false,
    selectedAccountId: null,
    loadAccounts: vi.fn(),
    loadDialogs: vi.fn(),
    selectChat: vi.fn(),
    markAsRead: vi.fn(),
    loadOlderMessages: vi.fn().mockResolvedValue(false),
    refreshActiveMessages: vi.fn(),
    ensureMessageLoaded: vi.fn(),
  } as never);

beforeEach(() => {
  useChatUiStore.getState().resetUi();
  Element.prototype.scrollIntoView = vi.fn();
  seedStore();
});

describe("ChatsView (smoke)", () => {
  it("renders the sidebar, the active conversation and its message", () => {
    render(<ChatsView />);
    expect(screen.getAllByText("Canal Uno").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Grupo Dos").length).toBeGreaterThan(0);
    expect(screen.getByText("hola desde el smoke test")).toBeInTheDocument();
    expect(screen.getByLabelText("Mensaje a enviar")).toBeInTheDocument();
  });

  it("selects another chat through the sidebar", () => {
    render(<ChatsView />);
    fireEvent.click(screen.getByRole("button", { name: /Grupo Dos/ }));
    expect(useChatStore.getState().selectChat).toHaveBeenCalledWith(200);
  });

  it("opens the delete dialog from a message and writes it to the UI store", () => {
    render(<ChatsView />);
    fireEvent.click(screen.getByRole("button", { name: "Eliminar mensaje" }));
    expect(useChatUiStore.getState().deleteMessageTargetId).toBe(1);
    expect(screen.getByText("¿Eliminar mensaje de Telegram?")).toBeInTheDocument();
  });

  it("enters selection mode from the store and shows the selection toggle", () => {
    render(<ChatsView />);
    act(() => {
      useChatUiStore.getState().setViewState((p) => ({ ...p, isSelectionMode: true }));
    });
    expect(screen.getByRole("button", { name: "Seleccionar mensaje" })).toBeInTheDocument();
  });

  it("resets the UI store when the view unmounts", () => {
    const { unmount } = render(<ChatsView />);
    act(() => {
      useChatUiStore.getState().setViewState((p) => ({ ...p, isSelectionMode: true, selectedMessageIds: [1] }));
    });
    unmount();
    expect(useChatUiStore.getState().isSelectionMode).toBe(false);
    expect(useChatUiStore.getState().selectedMessageIds).toEqual([]);
  });
});
