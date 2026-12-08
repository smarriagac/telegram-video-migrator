import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useChatNavigation, type UseChatNavigationParams } from "../hooks/useChatNavigation";
import { chatApi } from "../../infrastructure/chatApi";
import type { Chat, Message } from "../../domain/types";
import { initialChatUiState, type ChatUiData } from "../../application/useChatUiStore";

vi.mock("../../infrastructure/chatApi", () => ({
  chatApi: {
    fetchMessages: vi.fn(),
    resolveMessageLink: vi.fn(),
    openBot: vi.fn(),
  },
}));

const api = chatApi as unknown as {
  fetchMessages: ReturnType<typeof vi.fn>;
  resolveMessageLink: ReturnType<typeof vi.fn>;
  openBot: ReturnType<typeof vi.fn>;
};

const chat = (over: Partial<Chat> = {}): Chat => ({
  id: 100,
  title: "Canal",
  type: "channel",
  unread_count: 0,
  username: "micanal",
  account_id: 7,
  ...over,
});
const msg = (id: number, text = "t"): Message => ({
  id,
  chat_id: 100,
  sender_id: 1,
  sender_name: "x",
  text,
  date: "d",
  is_outgoing: false,
});

let ui: ChatUiData;
const setup = (over: Partial<UseChatNavigationParams> = {}) => {
  ui = { ...initialChatUiState };
  const setViewState = vi.fn((updater: (p: ChatUiData) => ChatUiData) => {
    ui = updater(ui);
  });
  const params: UseChatNavigationParams = {
    chats: [chat(), chat({ id: 200, title: "Otro", username: "otrocanal" })],
    activeChat: chat(),
    activeChatId: 100,
    activeMessages: [msg(1, "hola #pack"), msg(2, "nada"), msg(3, "#pack otra")],
    selectedAccountId: 5,
    viewState: ui,
    setViewState,
    selectChat: vi.fn().mockResolvedValue(undefined),
    loadDialogs: vi.fn().mockResolvedValue(undefined),
    ensureMessageLoaded: vi.fn(),
    ...over,
  };
  const hook = renderHook((p: UseChatNavigationParams) => useChatNavigation(p), { initialProps: params });
  return { params, hook, setViewState };
};

beforeEach(() => {
  vi.useFakeTimers();
  api.fetchMessages.mockReset().mockResolvedValue([]);
  api.resolveMessageLink.mockReset();
  api.openBot.mockReset();
  document.body.innerHTML = "";
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => vi.useRealTimers());

describe("loadMessageContext", () => {
  it("fetches 40 messages around the target (offset -10) and registers each in the store", async () => {
    api.fetchMessages.mockResolvedValue([msg(9), msg(10)]);
    const { params, hook } = setup();
    await act(async () => {
      await hook.result.current.loadMessageContext(100, 10, 5);
    });
    expect(api.fetchMessages).toHaveBeenCalledWith(100, 40, 10, 5, null, -10);
    expect(params.ensureMessageLoaded).toHaveBeenCalledTimes(2);
  });

  it("swallows API errors", async () => {
    api.fetchMessages.mockRejectedValue(new Error("boom"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.loadMessageContext(100, 10);
    });
    expect(warn).toHaveBeenCalled();
  });
});

describe("handleTelegramActionClick", () => {
  it("opens a bot conversation for start links", async () => {
    api.openBot.mockResolvedValue({ success: true, chat_id: 321 });
    const { params, hook } = setup();
    await act(async () => {
      await hook.result.current.handleTelegramActionClick("https://t.me/mibot?start=abc");
    });
    expect(api.openBot).toHaveBeenCalledWith("mibot", "abc", 5);
    expect(params.loadDialogs).toHaveBeenCalled();
    expect(params.selectChat).toHaveBeenCalledWith(321);
  });

  it("asks to join for invite links", async () => {
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.handleTelegramActionClick("https://t.me/+abcdefgh12");
    });
    expect(ui.inviteUrlToJoin).toBe("https://t.me/+abcdefgh12");
  });

  it("selects an already known chat for plain username links", async () => {
    const { params, hook } = setup();
    await act(async () => {
      await hook.result.current.handleTelegramActionClick("https://t.me/otrocanal");
    });
    expect(params.selectChat).toHaveBeenCalledWith(200);
  });

  it("offers to join unknown usernames", async () => {
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.handleTelegramActionClick("https://t.me/desconocido");
    });
    expect(ui.inviteUrlToJoin).toBe("https://t.me/desconocido");
  });

  it("opens external URLs in a new tab", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.handleTelegramActionClick("https://example.com/x");
    });
    expect(open).toHaveBeenCalledWith("https://example.com/x", "_blank", "noopener,noreferrer");
  });
});

describe("handleMessagePermalinkClick", () => {
  it("jumps and highlights when the message is already in the DOM of the current chat", async () => {
    const el = document.createElement("div");
    el.id = "msg-55";
    document.body.appendChild(el);
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.handleMessagePermalinkClick("https://t.me/micanal/55");
    });
    await act(async () => {
      vi.advanceTimersByTime(150);
    });
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(ui.highlightedMessageId).toBe(55);
    await act(async () => {
      vi.advanceTimersByTime(2600);
    });
    expect(ui.highlightedMessageId).toBeNull();
  });

  it("loads surrounding context first when the target is not rendered", async () => {
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.handleMessagePermalinkClick("https://t.me/micanal/77");
    });
    expect(api.fetchMessages).toHaveBeenCalledWith(100, 40, 77, 5, null, -10);
  });

  it("resolves links to other chats remotely and selects the resolved chat", async () => {
    api.resolveMessageLink.mockResolvedValue({ success: true, chat_id: 200, message_id: 9, message: msg(9) });
    const { params, hook } = setup();
    await act(async () => {
      await hook.result.current.handleMessagePermalinkClick("https://t.me/otrocanal/9");
    });
    expect(api.resolveMessageLink).toHaveBeenCalledWith("https://t.me/otrocanal/9", 5);
    expect(params.selectChat).toHaveBeenCalledWith(200);
  });

  it("falls back to the join prompt when the link cannot be resolved", async () => {
    api.resolveMessageLink.mockResolvedValue({ success: false });
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.handleMessagePermalinkClick("https://t.me/otrocanal/9");
    });
    expect(ui.inviteUrlToJoin).toBe("https://t.me/otrocanal/9");
  });

  it("asks to join when no message id can be extracted", async () => {
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.handleMessagePermalinkClick("https://t.me/c/123");
    });
    expect(ui.inviteUrlToJoin).toBe("https://t.me/c/123");
  });
});

describe("handleHashtagClick", () => {
  it("does nothing without an active chat", async () => {
    const { hook, setViewState } = setup({ activeChat: undefined });
    await act(async () => {
      await hook.result.current.handleHashtagClick("#pack");
    });
    expect(setViewState).not.toHaveBeenCalled();
  });

  it("opens the search bar, merges server and local matches and lands on the latest one", async () => {
    api.fetchMessages.mockImplementation(async (_c: number, limit: number, _o: unknown, _a: unknown, q: unknown) =>
      q === "#pack" && limit === 200 ? [msg(3, "#pack otra"), msg(10, "#pack remoto")] : []
    );
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.handleHashtagClick("#pack");
    });
    expect(ui.inChatSearchQuery).toBe("#pack");
    expect(ui.inChatSearchMatches).toEqual([1, 3, 10]);
    expect(ui.inChatSearchIndex).toBe(2);
  });

  it("reports an empty result", async () => {
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.handleHashtagClick("#nada");
    });
    expect(ui.inChatSearchQuery).toBe("#nada");
    expect(ui.inChatSearchMatches).toEqual([]);
  });

  it("falls back to local matches when the server search fails", async () => {
    api.fetchMessages.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.handleHashtagClick("#pack");
    });
    expect(ui.inChatSearchMatches).toEqual([1, 3]);
    expect(ui.inChatSearchIndex).toBe(1);
  });
});

describe("in-chat search navigation", () => {
  const withMatches = (index: number) => {
    const base = setup();
    ui = { ...ui, inChatSearchMatches: [1, 2, 3], inChatSearchIndex: index };
    base.hook.rerender({ ...base.params, viewState: ui });
    return base;
  };

  it("wraps around when moving next from the last match", async () => {
    const { hook } = withMatches(2);
    await act(async () => {
      await hook.result.current.handleInChatSearchNavigate("next");
    });
    expect(ui.inChatSearchIndex).toBe(0);
  });

  it("wraps to the end when moving prev from the first match", async () => {
    const { hook } = withMatches(0);
    await act(async () => {
      await hook.result.current.handleInChatSearchNavigate("prev");
    });
    expect(ui.inChatSearchIndex).toBe(2);
  });

  it("ignores navigation without matches", async () => {
    const { hook, setViewState } = setup();
    await act(async () => {
      await hook.result.current.handleInChatSearchNavigate("next");
    });
    expect(setViewState).not.toHaveBeenCalled();
  });

  it("closes and clears the search", () => {
    const { hook } = setup();
    ui = { ...ui, inChatSearchQuery: "#x", inChatSearchMatches: [1], inChatSearchIndex: 1 };
    act(() => hook.result.current.handleCloseInChatSearch());
    expect(ui.inChatSearchQuery).toBeNull();
    expect(ui.inChatSearchMatches).toEqual([]);
    expect(ui.inChatSearchIndex).toBe(0);
  });
});

describe("handleJumpToPinnedMessage", () => {
  it("does nothing without a pinned message", async () => {
    const { hook, setViewState } = setup();
    await act(async () => {
      await hook.result.current.handleJumpToPinnedMessage();
    });
    expect(setViewState).not.toHaveBeenCalled();
  });

  it("loads context when the pinned message is not rendered, then highlights it", async () => {
    const { params, hook } = setup();
    ui = { ...ui, pinnedMessage: msg(42) };
    hook.rerender({ ...params, viewState: ui });
    const el = document.createElement("div");
    el.id = "msg-42";
    await act(async () => {
      await hook.result.current.handleJumpToPinnedMessage();
    });
    expect(api.fetchMessages).toHaveBeenCalledWith(100, 40, 42, 5, null, -10);
    document.body.appendChild(el);
    await act(async () => {
      vi.advanceTimersByTime(150);
    });
    expect(ui.highlightedMessageId).toBe(42);
  });
});
