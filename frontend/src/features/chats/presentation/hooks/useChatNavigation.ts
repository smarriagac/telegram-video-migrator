import { chatApi } from "../../infrastructure/chatApi";
import type { Chat, Message } from "../../domain/types";
import type { ChatUiData } from "../../application/useChatUiStore";

export interface UseChatNavigationParams {
  chats: Chat[];
  activeChat: Chat | undefined;
  activeChatId: number | null;
  activeMessages: Message[];
  selectedAccountId: number | null;
  viewState: Pick<ChatUiData, "pinnedMessage" | "inChatSearchMatches" | "inChatSearchIndex">;
  setViewState: (updater: (prev: ChatUiData) => ChatUiData) => void;
  selectChat: (chatId: number) => Promise<void>;
  loadDialogs: (resetLimit?: boolean) => Promise<void>;
  ensureMessageLoaded: (chatId: number, message: Message) => void;
}

/**
 * Message navigation: permalinks, Telegram links, hashtag search, in-chat search
 * stepping and jumping to the pinned message. Moved verbatim out of ChatsView.
 */
export const useChatNavigation = ({
  chats,
  activeChat,
  activeChatId,
  activeMessages,
  selectedAccountId,
  viewState,
  setViewState,
  selectChat,
  loadDialogs,
  ensureMessageLoaded,
}: UseChatNavigationParams) => {
  const loadMessageContext = async (chatId: number, messageId: number, accountId?: number | null) => {
    try {
      // Fetch 40 messages around messageId, with 30 messages before it (add_offset=-10)
      const surrounding = await chatApi.fetchMessages(
        chatId,
        40,
        messageId,
        accountId || undefined,
        null,
        -10
      );
      if (surrounding && surrounding.length > 0) {
        for (const m of surrounding) {
          ensureMessageLoaded(chatId, m);
        }
      }
    } catch (e) {
      console.warn("Could not load message context:", e);
    }
  };

  const handleJumpToPinnedMessage = async () => {
    if (!viewState.pinnedMessage || !activeChat) return;
    const pinId = viewState.pinnedMessage.id;
    const el = document.getElementById(`msg-${pinId}`);
    if (!el) {
      await loadMessageContext(
        activeChat.id,
        pinId,
        selectedAccountId || activeChat.account_id
      );
    }
    setTimeout(() => {
      const targetEl = document.getElementById(`msg-${pinId}`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        setViewState((s) => ({ ...s, highlightedMessageId: pinId }));
        setTimeout(() => {
          setViewState((s) =>
            s.highlightedMessageId === pinId ? { ...s, highlightedMessageId: null } : s
          );
        }, 2600);
      }
    }, 150);
  };

  const handleMessagePermalinkClick = async (url: string) => {
    const clean = url.trim();
    const cMatch = clean.match(/(?:https?:\/\/)?(?:t\.me|telegram\.me)\/c\/(\d+)\/(\d+)/i);
    const uMatch = clean.match(/(?:(?:https?:\/\/)?(?:t\.me|telegram\.me)\/|@)?([a-zA-Z0-9_]{4,})\/\d+/i);

    let targetChatId: number | null = null;
    let targetMsgId: number | null = null;
    let username: string | null = null;

    if (cMatch) {
      targetChatId = Number(`-100${cMatch[1]}`);
      targetMsgId = Number(cMatch[2]);
    } else if (uMatch) {
      username = uMatch[1].toLowerCase();
      targetMsgId = Number(clean.match(/\d+$/)?.[0] || 0);
      const matchedChat = chats.find(
        (c) => c.username?.toLowerCase() === username || c.id.toString() === username
      );
      if (matchedChat) {
        targetChatId = matchedChat.id;
      }
    }

    if (!targetMsgId) {
      setViewState((s) => ({ ...s, inviteUrlToJoin: url }));
      return;
    }

    const triggerJumpAndHighlight = (msgId: number) => {
      setTimeout(() => {
        const el = document.getElementById(`msg-${msgId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          setViewState((s) => ({ ...s, highlightedMessageId: msgId }));
          setTimeout(() => {
            setViewState((s) => (s.highlightedMessageId === msgId ? { ...s, highlightedMessageId: null } : s));
          }, 2600);
        }
      }, 150);
    };

    const isCurrentChat =
      (targetChatId && activeChatId === targetChatId) ||
      (username && activeChat?.username?.toLowerCase() === username);

    if (isCurrentChat && activeChat) {
      const el = document.getElementById(`msg-${targetMsgId}`);
      if (el) {
        triggerJumpAndHighlight(targetMsgId);
        return;
      }
      // If element not in DOM, load context before and after
      await loadMessageContext(activeChat.id, targetMsgId, selectedAccountId || activeChat.account_id);
      triggerJumpAndHighlight(targetMsgId);
      return;
    }

    try {
      const resolved = await chatApi.resolveMessageLink(url, selectedAccountId);
      if (resolved && resolved.success) {
        const chatToSelect = resolved.chat_id;
        ensureMessageLoaded(chatToSelect, resolved.message);
        await loadMessageContext(chatToSelect, resolved.message_id, selectedAccountId);
        if (activeChatId !== chatToSelect) {
          await selectChat(chatToSelect);
        }
        setTimeout(() => {
          triggerJumpAndHighlight(resolved.message_id);
        }, 350);
      } else {
        setViewState((s) => ({ ...s, inviteUrlToJoin: url }));
      }
    } catch (e) {
      console.warn("Could not resolve message permalink remotely:", e);
      if (targetChatId) {
        await selectChat(targetChatId);
        triggerJumpAndHighlight(targetMsgId);
      } else {
        setViewState((s) => ({ ...s, inviteUrlToJoin: url }));
      }
    }
  };

  const handleTelegramActionClick = async (url: string) => {
    const clean = url.trim();

    // 1. Bot Start link: t.me/<bot>?start=<param> or t.me/<bot>?startgroup=<param>
    const botStartMatch = clean.match(
      /(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]{4,})\?(?:start|startgroup)=([a-zA-Z0-9_-]+)/i
    );
    if (botStartMatch) {
      const botUser = botStartMatch[1];
      const startParam = botStartMatch[2];
      try {
        const res = await chatApi.openBot(botUser, startParam, selectedAccountId);
        if (res.success && res.chat_id) {
          await loadDialogs();
          await selectChat(res.chat_id);
          return;
        }
      } catch (err) {
        console.warn("Could not start bot conversation:", err);
      }
    }

    // 2. Message Permalink: t.me/<chat>/<id> or t.me/c/<id>/<id>
    const isMessagePermalink = /(?:(?:https?:\/\/)?(?:t\.me|telegram\.me)\/(?:c\/\d+|[a-zA-Z0-9_]{4,})\/\d+)/i.test(clean);
    if (isMessagePermalink) {
      handleMessagePermalinkClick(clean);
      return;
    }

    // 3. Invite / Join Link: t.me/+hash or t.me/joinchat/hash
    const isInvite = /(?:t\.me\/(?:\+|joinchat\/)|\+)/i.test(clean);
    if (isInvite) {
      setViewState((s) => ({ ...s, inviteUrlToJoin: clean }));
      return;
    }

    // 4. Plain username / channel link: t.me/<username>
    const userMatch = clean.match(/(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]{4,})$/i);
    if (userMatch) {
      const targetUser = userMatch[1].toLowerCase();
      const existing = chats.find(
        (c) => c.username?.toLowerCase() === targetUser || c.id.toString() === targetUser
      );
      if (existing) {
        await selectChat(existing.id);
        return;
      }
      setViewState((s) => ({ ...s, inviteUrlToJoin: clean }));
      return;
    }

    // 5. External non-Telegram URL
    if (/^https?:\/\//i.test(clean)) {
      window.open(clean, "_blank", "noopener,noreferrer");
    }
  };

  const handleHashtagClick = async (tag: string, sourceMsgId?: number) => {
    if (!activeChat) return;

    const cleanTag = tag.trim().toLowerCase();

    // 1. Immediately present the search bar with active query and searching state
    setViewState((prev) => ({
      ...prev,
      inChatSearchQuery: tag,
      inChatSearchMatches: [],
      inChatSearchIndex: 0,
    }));

    try {
      // 2. Query Telegram server across full channel history (limit 200)
      const serverMsgs = await chatApi.fetchMessages(
        activeChat.id,
        200,
        null,
        selectedAccountId || activeChat.account_id,
        tag
      );

      // 3. Ensure all returned server messages are registered in store
      if (serverMsgs && serverMsgs.length > 0) {
        for (const sMsg of serverMsgs) {
          ensureMessageLoaded(activeChat.id, sMsg);
        }
      }

      // 4. Collect unique matching message IDs (from server and active in-memory buffer)
      const matchesSet = new Set<number>();
      for (const m of serverMsgs || []) {
        matchesSet.add(m.id);
      }
      for (const m of activeMessages) {
        if (m.text && m.text.toLowerCase().includes(cleanTag)) {
          matchesSet.add(m.id);
        }
      }

      const matches = Array.from(matchesSet).sort((a, b) => a - b);

      if (matches.length === 0) {
        setViewState((prev) => ({
          ...prev,
          inChatSearchMatches: [],
          inChatSearchIndex: 0,
        }));
        return;
      }

      // 5. Helper to identify directory/index messages
      const isDir = (id: number) => {
        const msg = (serverMsgs || []).find((m) => m.id === id) || activeMessages.find((m) => m.id === id);
        return Boolean(
          msg?.text && (
            msg.text.includes("📌 **ÍNDICE") ||
            msg.text.includes("📌 ÍNDICE") ||
            msg.text.includes("ÍNDICE DE ETIQUETAS Y CONTENIDO")
          )
        );
      };

      // 6. Smart target selection:
      // If clicked from a directory message (or modal), jump to the latest content publication
      const nonDirIndices = matches
        .map((id, idx) => ({ id, idx, isDir: isDir(id) }))
        .filter((item) => !item.isDir);

      let targetIndex = matches.length - 1;
      const clickedFromDirectory = sourceMsgId ? isDir(sourceMsgId) : false;

      if (clickedFromDirectory || (sourceMsgId === undefined && nonDirIndices.length > 0)) {
        if (nonDirIndices.length > 0) {
          targetIndex = nonDirIndices[nonDirIndices.length - 1].idx;
        }
      } else if (sourceMsgId && matches.includes(sourceMsgId)) {
        targetIndex = matches.indexOf(sourceMsgId);
      }

      const targetMsgId = matches[targetIndex];

      // Pre-load context around target message (30 messages before and 9 after)
      await loadMessageContext(
        activeChat.id,
        targetMsgId,
        selectedAccountId || activeChat.account_id
      );

      setViewState((prev) => ({
        ...prev,
        inChatSearchMatches: matches,
        inChatSearchIndex: targetIndex,
      }));

      // Scroll smoothly to target after React commits newly loaded messages
      setTimeout(() => {
        const el = document.getElementById(`msg-${targetMsgId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          setViewState((s) => ({ ...s, highlightedMessageId: targetMsgId }));
          setTimeout(() => {
            setViewState((s) => (s.highlightedMessageId === targetMsgId ? { ...s, highlightedMessageId: null } : s));
          }, 2600);
        }
      }, 150);
    } catch (err) {
      console.error("Error searching hashtag on server:", err);
      const fallbackMatches = activeMessages
        .filter((m) => m.text && m.text.toLowerCase().includes(cleanTag))
        .map((m) => m.id);

      setViewState((prev) => ({
        ...prev,
        inChatSearchMatches: fallbackMatches,
        inChatSearchIndex: Math.max(0, fallbackMatches.length - 1),
      }));
    }
  };

  const handleInChatSearchNavigate = async (direction: "prev" | "next") => {
    const { inChatSearchMatches, inChatSearchIndex } = viewState;
    if (inChatSearchMatches.length === 0 || !activeChat) return;

    let newIndex = direction === "next" ? inChatSearchIndex + 1 : inChatSearchIndex - 1;
    if (newIndex >= inChatSearchMatches.length) newIndex = 0;
    if (newIndex < 0) newIndex = inChatSearchMatches.length - 1;

    const targetMsgId = inChatSearchMatches[newIndex];

    // Pre-load surrounding context if not yet in DOM
    const el = document.getElementById(`msg-${targetMsgId}`);
    if (!el) {
      await loadMessageContext(
        activeChat.id,
        targetMsgId,
        selectedAccountId || activeChat.account_id
      );
    }

    setViewState((prev) => ({
      ...prev,
      inChatSearchIndex: newIndex,
    }));

    setTimeout(() => {
      const targetEl = document.getElementById(`msg-${targetMsgId}`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        setViewState((s) => ({ ...s, highlightedMessageId: targetMsgId }));
        setTimeout(() => {
          setViewState((s) => (s.highlightedMessageId === targetMsgId ? { ...s, highlightedMessageId: null } : s));
        }, 2600);
      }
    }, 150);
  };

  const handleCloseInChatSearch = () => {
    setViewState((prev) => ({
      ...prev,
      inChatSearchQuery: null,
      inChatSearchMatches: [],
      inChatSearchIndex: 0,
    }));
  };

  return {
    loadMessageContext,
    handleJumpToPinnedMessage,
    handleMessagePermalinkClick,
    handleTelegramActionClick,
    handleHashtagClick,
    handleInChatSearchNavigate,
    handleCloseInChatSearch,
  };
};
