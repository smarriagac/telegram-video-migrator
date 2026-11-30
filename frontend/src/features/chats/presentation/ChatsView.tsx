import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Send,
  Users,
  Radio,
  User as UserIcon,
  CheckCheck,
  MoreVertical,
  ShieldAlert,
  Loader2,
  RefreshCw,
  X,
  Check,
  Lock,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  Key,
  CheckSquare,
  Tag,
  Crown,
  DownloadCloud,
  Forward,
  Hash,
  Pin,
} from "lucide-react";
import { ConfirmDialog } from "@/shared/components/ui/confirm-dialog";
import { useChatStore } from "../application/useChatStore";
import { chatApi } from "../infrastructure/chatApi";
import { Message } from "../domain/types";
import { Button } from "@/shared/components/ui/button";
import { Badge } from "@/shared/components/ui/badge";
import { ViewHeader } from "@/shared/components/ViewHeader";
import { ChatAvatar } from "@/shared/components/ui/chat-avatar";
import { OrganizeChannelModal } from "@/features/migration/presentation/components/OrganizeChannelModal";
import { BroadcastMessageModal } from "./components/BroadcastMessageModal";
import { MediaIngestionModal } from "@/features/migration/presentation/components/MediaIngestionModal";
import { FeedWatcherModal } from "@/features/migration/presentation/components/FeedWatcherModal";
import { ForwardMessagesModal } from "./components/ForwardMessagesModal";
import { JoinInviteModal } from "./components/JoinInviteModal";
import { ChatProfileModal } from "./components/ChatProfileModal";
import { HashtagDirectoryModal } from "./components/HashtagDirectoryModal";
import { VipAccessDialog, type VipModalState } from "./components/VipAccessDialog";
import { UserVipMembershipsDialog } from "./components/UserVipMembershipsDialog";
import { DeleteMessageDialog } from "./components/DeleteMessageDialog";
import { CinemaMediaViewer } from "./components/CinemaMediaViewer";
import { MessageBubble } from "./components/MessageBubble";
import { FileAttachmentBanner } from "./components/FileAttachmentBanner";
import { MessageComposer } from "./components/MessageComposer";
import { ChatListSidebar } from "./components/ChatListSidebar";
import { ChannelMessageItem, Channel } from "@/features/migration/domain/types";
import { cn } from "@/shared/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/components/ui/popover";
import { channelApi, ManagedChannel, VipMembership } from "@/features/channels/infrastructure/channelApi";
import { ChatMessagesSkeleton } from "@/shared/components/ui/skeleton";


interface ExtraViewState {
  editText: string;
  vipModal: VipModalState | null;
  channels: ManagedChannel[];
  isSubmitting: boolean;
  userMemberships: VipMembership[];
  showUserVipPopover: boolean;
  deleteMessageTargetId: number | null;
  selectedMessageIds: number[];
  isSelectionMode: boolean;
  organizeModalOpen: boolean;
  previewModalMsg: Message | null;
  broadcastModalOpen: boolean;
  isIngestionModalOpen: boolean;
  isFeedWatcherModalOpen: boolean;
  forwardModalOpen: boolean;
  forwardMessageIds: number[];
  profileModalOpen: boolean;
  inviteUrlToJoin: string | null;
  highlightedMessageId: number | null;
  hashtagModalOpen: boolean;
  hashtagModalTargetMsgId: number | null;
  inChatSearchQuery: string | null;
  inChatSearchMatches: number[];
  inChatSearchIndex: number;
  pinnedMessage: Message | null;
  pinConfirmTargetMsg: Message | null;
}

export const ChatsView: React.FC = () => {
  // STRICT ARCHITECTURAL CONSTRAINT: Exactly 2 useState hooks per view.
  // 1: Local controlled input for typing messages / captions
  const [inputText, setInputText] = useState<string>("");
  // 2: Consolidated view state (inline edit, VIP modal, managed channels, submitting)
  const [viewState, setViewState] = useState<ExtraViewState>({
    editText: "",
    vipModal: null,
    channels: [],
    isSubmitting: false,
    userMemberships: [],
    showUserVipPopover: false,
    deleteMessageTargetId: null,
    selectedMessageIds: [],
    isSelectionMode: false,
    organizeModalOpen: false,
    previewModalMsg: null,
    broadcastModalOpen: false,
    isIngestionModalOpen: false,
    isFeedWatcherModalOpen: false,
    forwardModalOpen: false,
    forwardMessageIds: [],
    profileModalOpen: false,
    inviteUrlToJoin: null,
    highlightedMessageId: null,
    hashtagModalOpen: false,
    hashtagModalTargetMsgId: null,
    inChatSearchQuery: null,
    inChatSearchMatches: [],
    inChatSearchIndex: 0,
    pinnedMessage: null,
    pinConfirmTargetMsg: null,
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const unreadDividerRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);

  const chats = useChatStore((state) => state.chats);
  const activeChatId = useChatStore((state) => state.activeChatId);
  const messages = useChatStore((state) => state.messages);
  const searchFilter = useChatStore((state) => state.searchFilter);
  const categoryFilter = useChatStore((state) => state.categoryFilter);
  const isLoadingDialogs = useChatStore((state) => state.isLoadingDialogs);
  const isLoadingMoreDialogs = useChatStore((state) => state.isLoadingMoreDialogs);
  const hasMoreDialogs = useChatStore((state) => state.hasMoreDialogs);
  const isLoadingMessages = useChatStore((state) => state.isLoadingMessages);
  const isUploading = useChatStore((state) => state.isUploading);
  const selectedFile = useChatStore((state) => state.selectedFile);
  const filePreviewUrl = useChatStore((state) => state.filePreviewUrl);
  const editingMessage = useChatStore((state) => state.editingMessage);
  const error = useChatStore((state) => state.error);
  const accounts = useChatStore((state) => state.accounts);
  const selectedAccountId = useChatStore((state) => state.selectedAccountId);
  const isScrolledUp = useChatStore((state) => state.isScrolledUp);
  const isLoadingOlderMessages = useChatStore((state) => state.isLoadingOlderMessages);
  const hasMoreOlderMessages = useChatStore((state) => state.hasMoreOlderMessages);

  const loadAccounts = useChatStore((state) => state.loadAccounts);
  const setSelectedAccountId = useChatStore((state) => state.setSelectedAccountId);
  const loadDialogs = useChatStore((state) => state.loadDialogs);
  const loadMoreDialogs = useChatStore((state) => state.loadMoreDialogs);
  const setCategoryFilter = useChatStore((state) => state.setCategoryFilter);
  const selectChat = useChatStore((state) => state.selectChat);
  const loadOlderMessages = useChatStore((state) => state.loadOlderMessages);
  const markAsRead = useChatStore((state) => state.markAsRead);
  const setIsScrolledUp = useChatStore((state) => state.setIsScrolledUp);
  const sendMessage = useChatStore((state) => state.sendMessage);
  const uploadMedia = useChatStore((state) => state.uploadMedia);
  const deleteMessage = useChatStore((state) => state.deleteMessage);
  const editMessage = useChatStore((state) => state.editMessage);
  const setSelectedFile = useChatStore((state) => state.setSelectedFile);
  const setEditingMessage = useChatStore((state) => state.setEditingMessage);
  const setSearchFilter = useChatStore((state) => state.setSearchFilter);
  const clearError = useChatStore((state) => state.clearError);
  const refreshActiveMessages = useChatStore((state) => state.refreshActiveMessages);
  const ensureMessageLoaded = useChatStore((state) => state.ensureMessageLoaded);

  useEffect(() => {
    loadAccounts();
    loadDialogs();
  }, [loadAccounts, loadDialogs]);

  const activeChat = chats.find((c) => c.id === activeChatId) || chats[0];
  const activeMessages = activeChat ? messages[activeChat.id] || [] : [];

  const destinationChannels: Channel[] = useMemo(() => {
    return chats.map((c) => ({
      id: c.id,
      title: c.title,
      username: c.username || null,
      can_post: c.can_post ?? true,
      account_id: c.account_id,
      type: c.type,
    }));
  }, [chats]);

  const chatSelectedMessagesList: ChannelMessageItem[] = useMemo(() => {
    const setIds = new Set(viewState.selectedMessageIds);
    return activeMessages
      .filter((m) => setIds.has(m.id))
      .map((m) => ({
        id: m.id,
        channel_id: m.chat_id,
        text: m.text || "",
        media_type: m.media_type || "text",
        date: m.date,
        file_size: null,
        views: null,
        is_migrated: false,
      }));
  }, [activeMessages, viewState.selectedMessageIds]);

  const previewableMessages = useMemo(
    () =>
      activeMessages.filter(
        (m) => m.media_type === "photo" || m.media_type === "video" || m.media_type === "document"
      ),
    [activeMessages]
  );

  const previewIndex = useMemo(
    () =>
      viewState.previewModalMsg
        ? previewableMessages.findIndex((m) => m.id === viewState.previewModalMsg?.id)
        : -1,
    [viewState.previewModalMsg, previewableMessages]
  );

  const hasPrevPreview = previewIndex > 0;
  const hasNextPreview = previewIndex >= 0 && previewIndex < previewableMessages.length - 1;

  const handlePrevPreview = () => {
    if (hasPrevPreview) {
      setViewState((prev) => ({
        ...prev,
        previewModalMsg: previewableMessages[previewIndex - 1],
      }));
    }
  };

  const handleNextPreview = () => {
    if (hasNextPreview) {
      setViewState((prev) => ({
        ...prev,
        previewModalMsg: previewableMessages[previewIndex + 1],
      }));
    }
  };

  const firstUnreadIndex =
    (activeChat?.unread_count || 0) > 0
      ? activeMessages.findIndex(
          (m) =>
            !m.is_outgoing &&
            (activeChat?.read_inbox_max_id ? m.id > activeChat.read_inbox_max_id : !m.is_read)
        )
      : -1;

  // Single-fire scroll on chat change or initial messages load
  useEffect(() => {
    if (activeMessages.length === 0) return;

    const timer = setTimeout(() => {
      if (firstUnreadIndex !== -1 && unreadDividerRef.current) {
        unreadDividerRef.current.scrollIntoView({ behavior: "auto", block: "center" });
      } else {
        messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
      }
    }, 50);

    return () => clearTimeout(timer);
  }, [activeChatId, activeMessages.length > 0]);

  // Reset multi-select mode if switching to another chat
  useEffect(() => {
    setViewState((prev) => ({
      ...prev,
      isSelectionMode: false,
      selectedMessageIds: [],
    }));
  }, [activeChatId]);

  // Fetch VIP memberships associated with the active user chat
  useEffect(() => {
    if (!activeChat || activeChat.type !== "user") {
      setViewState((s) => ({ ...s, userMemberships: [], showUserVipPopover: false }));
      return;
    }
    let isCancelled = false;
    channelApi
      .listVipMembers({
        userId: activeChat.id,
        username: activeChat.username || undefined,
      })
      .then((mList) => {
        if (!isCancelled) {
          setViewState((s) => ({ ...s, userMemberships: mList }));
        }
      })
      .catch(() => {});

    // Preload channels for title resolution
    if (viewState.channels.length === 0) {
      channelApi.listManagedChannels().then((chs) => {
        if (!isCancelled) {
          setViewState((s) => ({ ...s, channels: chs }));
        }
      });
    }

    return () => {
      isCancelled = true;
    };
  }, [activeChatId, activeChat?.username]);

  // Filter dialogs by search query AND category
  const filteredChats = chats.filter((c) => {
    const title = c.title || "";
    const matchesSearch = title.toLowerCase().includes(searchFilter.toLowerCase());
    const matchesCategory = categoryFilter === "all" || c.type === categoryFilter;
    return matchesSearch && matchesCategory;
  });


  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFile) {
      await uploadMedia(selectedFile, inputText);
      setInputText("");
    } else if (inputText.trim()) {
      await sendMessage(inputText);
      setInputText("");
    }
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 50);
  };

  const handleBotButtonClick = async (
    msg: Message,
    btn: { text: string; row?: number; col?: number },
    rowIdx: number,
    colIdx: number
  ) => {
    try {
      await chatApi.clickMessageButton(msg.chat_id, msg.id, {
        button_text: btn.text,
        row: btn.row ?? rowIdx,
        col: btn.col ?? colIdx,
        account_id: selectedAccountId || activeChat?.account_id,
      });
      await refreshActiveMessages();
    } catch (err: any) {
      console.error("Bot button click error:", err);
    }
  };

  const handleStartEdit = (msg: { id: number; text: string }) => {
    setEditingMessage({ id: msg.id, text: msg.text });
    setViewState((s) => ({ ...s, editText: msg.text }));
  };

  const handleSaveEdit = async (msgId: number) => {
    if (!viewState.editText.trim()) return;
    await editMessage(msgId, viewState.editText);
    setViewState((s) => ({ ...s, editText: "" }));
  };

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

  // Fetch pinned message whenever activeChat changes
  useEffect(() => {
    if (!activeChat) {
      setViewState((s) => ({ ...s, pinnedMessage: null, pinConfirmTargetMsg: null }));
      return;
    }
    let isCancelled = false;
    chatApi
      .fetchPinnedMessage(activeChat.id, selectedAccountId || activeChat.account_id)
      .then((pinned) => {
        if (!isCancelled) {
          setViewState((s) => ({ ...s, pinnedMessage: pinned }));
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setViewState((s) => ({ ...s, pinnedMessage: null }));
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [activeChatId, selectedAccountId, activeChat?.account_id]);

  const handleStartLongPress = (msg: Message) => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = setTimeout(() => {
      setViewState((prev) => ({
        ...prev,
        pinConfirmTargetMsg: msg,
      }));
    }, 500);
  };

  const handleCancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleConfirmPin = async () => {
    const target = viewState.pinConfirmTargetMsg;
    if (!target || !activeChat) return;
    try {
      const pinned = await chatApi.pinMessage(
        activeChat.id,
        target.id,
        selectedAccountId || activeChat.account_id,
        false
      );
      setViewState((prev) => ({
        ...prev,
        pinnedMessage: pinned || target,
        pinConfirmTargetMsg: null,
      }));
    } catch (err) {
      console.error("Error pinning message:", err);
      setViewState((prev) => ({ ...prev, pinConfirmTargetMsg: null }));
    }
  };

  const handleUnpinMessage = async () => {
    if (!activeChat || !viewState.pinnedMessage) return;
    const targetId = viewState.pinnedMessage.id;
    try {
      await chatApi.unpinMessage(
        activeChat.id,
        targetId,
        selectedAccountId || activeChat.account_id
      );
      setViewState((prev) => ({ ...prev, pinnedMessage: null }));
    } catch (err) {
      console.error("Error unpinning message:", err);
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

  const handlePublishDirectory = async (text: string) => {
    if (!activeChat) return;
    await sendMessage(text);
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  const handleLoadDraftDirectory = (text: string) => {
    setInputText(text);
  };

  const openVipModal = async () => {
    let channels = viewState.channels;
    if (channels.length === 0) {
      const fetched = await channelApi.listManagedChannels();
      channels = fetched.filter((c) => c.can_post);
    }
    setViewState((s) => ({
      ...s,
      channels,
      vipModal: {
        isOpen: true,
        channelId: channels[0]?.id || 0,
        durationDays: 30,
        directInvite: false,
        autoSendDm: true,
        feedback: null,
      },
    }));
  };

  const handleConfirmVipModal = async () => {
    if (!viewState.vipModal || !activeChat) return;
    const { channelId, durationDays, directInvite, autoSendDm } = viewState.vipModal;
    if (!channelId) {
      setViewState((s) => ({
        ...s,
        vipModal: s.vipModal
          ? {
              ...s.vipModal,
              feedback: { message: "Seleccioná un canal o grupo destino.", type: "error" },
            }
          : null,
      }));
      return;
    }

    setViewState((s) => ({ ...s, isSubmitting: true }));
    try {
      const targetIdentifier = activeChat.username ? `@${activeChat.username}` : String(activeChat.id);
      const res = await channelApi.addMemberToChannel({
        channelId,
        userIdOrUsername: targetIdentifier,
        durationDays,
        directInvite,
        autoSendDm,
        accountId: selectedAccountId || activeChat.account_id || null,
      });

      if (autoSendDm) {
        await refreshActiveMessages();
      }

      setViewState((s) => ({
        ...s,
        isSubmitting: false,
        vipModal: s.vipModal
          ? {
              ...s.vipModal,
              feedback: {
                message: res.message || "¡Acceso concedido exitosamente!",
                type: "success",
              },
            }
          : null,
      }));

      setTimeout(() => {
        setViewState((s) => ({ ...s, vipModal: null }));
      }, 2500);
    } catch (err: any) {
      setViewState((s) => ({
        ...s,
        isSubmitting: false,
        vipModal: s.vipModal
          ? {
              ...s.vipModal,
              feedback: {
                message: err.message || "Error al asignar acceso al canal.",
                type: "error",
              },
            }
          : null,
      }));
    }
  };

  return (
    <div
      className={cn(
        "w-full h-full flex flex-col min-h-0 overflow-hidden",
        activeChatId ? "space-y-0 md:space-y-3" : "space-y-2.5 sm:space-y-3"
      )}
    >
      {/* Toolbar / Actions */}
      <ViewHeader className={cn("w-full", activeChatId && "hidden md:flex")}>
        <div className="flex items-center justify-between w-full gap-2">
          {accounts.length > 1 ? (
            <div className="flex items-center bg-secondary/60 border border-border rounded-lg p-0.5 gap-1 shrink-0">
              {accounts.map((acc) => {
                const isActive = selectedAccountId === acc.id;
                return (
                  <Button type="button" variant="ghost" aria-pressed={isActive}
                    key={acc.id}
                    onClick={() => setSelectedAccountId(acc.id)}
                    className={cn(
"h-auto hover:bg-transparent",
                      "px-2.5 py-1 text-xs rounded-md font-medium transition-all cursor-pointer",
                      isActive
                        ? "bg-primary text-primary-foreground font-semibold shadow-xs hover:bg-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary/60"
                    )}
                  >
                    {acc.name}
                  </Button>
                );
              })}
            </div>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
            <Button
              onClick={() => setViewState((s) => ({ ...s, broadcastModalOpen: true }))}
              variant="default"
              size="sm"
              className="rounded-md text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold h-8 flex-1 sm:flex-none cursor-pointer shadow-xs gap-1.5"
              title="Crear un mensaje rico y difundirlo simultáneamente a múltiples canales y grupos"
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Difusión Multicanal</span>
              <span className="sm:hidden">Difusión</span>
            </Button>

            <Button
              onClick={() => loadDialogs(true)}
              disabled={isLoadingDialogs}
              variant="outline"
              size="sm"
              className="rounded-md border-border text-xs hover:bg-secondary/60 h-8 shrink-0 cursor-pointer gap-1.5 px-2.5 sm:px-3"
            >
              <RefreshCw
                className={cn("w-3.5 h-3.5", isLoadingDialogs && "animate-spin text-primary")}
              />
              <span className="hidden sm:inline">Sincronizar</span>
            </Button>
          </div>
        </div>
      </ViewHeader>

      {/* Main Chat Interface: Bound height with flex/grid */}
      <div
        className={cn(
          "flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 bg-card overflow-hidden shadow-sm",
          "border-0 md:border md:border-border rounded-none md:rounded-md"
        )}
      >
        {/* Left Column: Chat List (4 cols on lg, 3 cols on xl) */}
        <ChatListSidebar
          chats={chats}
          filteredChats={filteredChats}
          activeChatId={activeChat?.id ?? null}
          accountId={selectedAccountId}
          searchFilter={searchFilter}
          categoryFilter={categoryFilter}
          isLoadingDialogs={isLoadingDialogs}
          hasMoreDialogs={hasMoreDialogs}
          isLoadingMoreDialogs={isLoadingMoreDialogs}
          isChatOpen={Boolean(activeChatId)}
          onSearchChange={setSearchFilter}
          onCategoryChange={setCategoryFilter}
          onSelectChat={selectChat}
          onLoadMore={loadMoreDialogs}
          onReload={() => loadDialogs(true)}
        />

        {/* Right Column: Active Conversation (7-8 cols on lg, 9 cols on xl) */}
        <section
          className={cn(
            "md:col-span-7 lg:col-span-8 xl:col-span-9 flex flex-col bg-background h-full min-h-0 overflow-hidden",
            activeChatId ? "flex" : "hidden md:flex"
          )}
        >
          {activeChat ? (
            <>
              {/* Conversation Header (shrink-0) */}
              <div className="p-2.5 px-3 border-b border-border flex items-center justify-between bg-card shrink-0 gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <Button variant="ghost"
                    type="button"
                    onClick={() => selectChat(0)}
                    className="h-auto hover:bg-transparent md:hidden p-1.5 -ml-1 text-muted-foreground hover:text-foreground rounded-md hover:bg-muted transition-colors shrink-0"
                    title="Volver a la lista de chats"
                    aria-label="Volver a la lista de chats"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </Button>
                  <div
                    onClick={() => setViewState((prev) => ({ ...prev, profileModalOpen: true }))}
                    className="flex items-center gap-2 cursor-pointer group/header hover:opacity-90 transition-opacity min-w-0"
                    title="Ver perfil e información de la comunidad"
                  >
                    <ChatAvatar
                      id={activeChat.id}
                      title={activeChat.title}
                      avatarColor={activeChat.avatar_color}
                      accountId={selectedAccountId || activeChat.account_id}
                      className="w-7 h-7 rounded-md transition-transform group-hover/header:scale-105 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-xs sm:text-sm font-bold text-white leading-tight truncate max-w-[130px] sm:max-w-[220px] md:max-w-xs group-hover/header:text-primary transition-colors">
                        {activeChat.title || "Conversación"}
                      </h2>
                      <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                        {/* Presence / Member Count / Subscriber Count */}
                        {activeChat.type === "user" ? (
                          activeChat.is_online ? (
                            <span className="text-[11px] text-emerald-400 font-mono flex items-center gap-1 shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                              En línea
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted-foreground font-mono truncate">
                              {activeChat.status_text || "Desconectado"}
                            </span>
                          )
                        ) : activeChat.type === "channel" ? (
                          <span className="text-[11px] text-muted-foreground font-mono flex items-center gap-1 truncate">
                            <Radio className="w-2.5 h-2.5 text-primary shrink-0" />
                            <span className="truncate">{activeChat.status_text || "Canal"}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-muted-foreground font-mono flex items-center gap-1 truncate">
                            <Users className="w-2.5 h-2.5 text-primary shrink-0" />
                            <span className="truncate">{activeChat.status_text || "Grupo"}</span>
                          </span>
                        )}

                        {/* Own Group / Channel Badge (Tablets & Desktop) */}
                        {activeChat.is_creator && (
                          <Badge
                            variant="outline"
                            className="hidden sm:inline-flex text-[11px] font-mono px-1.5 py-0.2 rounded border-amber-500/35 text-amber-400 bg-amber-500/10 items-center gap-1 font-semibold shrink-0"
                          >
                            <Crown className="w-2.5 h-2.5" />
                            <span>{activeChat.type === "channel" ? "Canal Propio" : "Grupo Propio"}</span>
                          </Badge>
                        )}
                        {!activeChat.is_creator && activeChat.is_admin && (
                          <Badge
                            variant="outline"
                            className="hidden sm:inline-flex text-[11px] font-mono px-1.5 py-0.2 rounded border-primary/35 text-primary bg-primary/10 items-center gap-1 font-semibold shrink-0"
                          >
                            Admin
                          </Badge>
                        )}

                        {/* Permissions Badge (Tablets & Desktop) */}
                        {activeChat.can_post === false ? (
                          <span className="hidden sm:inline-flex text-[11px] text-amber-400 font-mono items-center gap-1 px-1.5 py-0.2 rounded bg-amber-500/15 border border-amber-500/30 shrink-0">
                            <Lock className="w-2.5 h-2.5" />
                            Solo Lectura
                          </span>
                        ) : (
                          <span className="hidden sm:inline-flex text-[11px] text-cyan-400 font-mono items-center gap-1 px-1.5 py-0.2 rounded bg-cyan-500/10 border border-cyan-500/20 shrink-0">
                            <Check className="w-2.5 h-2.5" />
                            Envío Habilitado
                          </span>
                        )}

                        {viewState.userMemberships.length > 0 && (
                          <Button variant="ghost"
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewState((s) => ({
                                ...s,
                                showUserVipPopover: !s.showUserVipPopover,
                              }));
                            }}
                            className="h-auto hover:bg-transparent hidden sm:inline-flex text-[11px] text-primary font-mono items-center gap-1 px-1.5 py-0.2 rounded bg-primary/15 border border-primary/30 hover:bg-primary/25 transition-colors font-semibold cursor-pointer shrink-0"
                            title="Click para ver los canales/grupos VIP asociados a este usuario"
                          >
                            <Key className="w-2.5 h-2.5 text-primary" />
                            <span>{viewState.userMemberships.length} VIP</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: Quick actions on desktop, Unified Popover on mobile */}
                <div className="flex items-center gap-1 shrink-0">
                  {/* Action button to add user to managed channel / generate VIP pass (Desktop) */}
                  {activeChat.type === "user" && (
                    <Button
                      onClick={openVipModal}
                      variant="outline"
                      size="sm"
                      className="hidden md:inline-flex h-7 text-[11px] text-cyan-400 border-cyan-500/40 hover:bg-cyan-500/10 items-center gap-1.5 px-2.5 rounded-md shrink-0 shadow-sm font-medium"
                      title="Agregar usuario a un canal/grupo administrado o enviar Pase VIP"
                    >
                      <Key className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="hidden lg:inline">Pase VIP / Canal</span>
                    </Button>
                  )}

                  {activeChat.unread_count > 0 && (
                    <Button
                      onClick={() => markAsRead(activeChat.id)}
                      variant="ghost"
                      size="sm"
                      className="h-7 text-[11px] text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10 flex items-center gap-1 px-1.5 sm:px-2 border border-cyan-500/30 rounded-md shrink-0"
                      title="Marcar todos los mensajes como leídos en Telegram"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Marcar leído </span>
                      <span className="font-bold font-mono">({activeChat.unread_count})</span>
                    </Button>
                  )}

                  {/* Button: Ingestar TikTok/Reels (Desktop/Tablet) */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setViewState((prev) => ({ ...prev, isIngestionModalOpen: true }))
                    }
                    className="hidden lg:inline-flex h-7 text-[11px] items-center gap-1 px-2 rounded-md shrink-0 border-pink-500/30 text-pink-400 hover:text-pink-300 hover:bg-pink-500/10 font-mono cursor-pointer transition-all"
                    title="Descargar e ingestar clip de TikTok, Reels o Shorts directo a este chat"
                  >
                    <DownloadCloud className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">TikTok/Reels</span>
                  </Button>

                  {/* Button: Auto-Pilot Feeds Watcher (Desktop) */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setViewState((prev) => ({ ...prev, isFeedWatcherModalOpen: true }))
                    }
                    className="hidden xl:inline-flex h-7 text-[11px] items-center gap-1 px-2 rounded-md shrink-0 border-violet-500/30 text-violet-400 hover:text-violet-300 hover:bg-violet-500/10 font-mono cursor-pointer transition-all"
                    title="Configurar monitor automático de perfiles de TikTok, Reels y Shorts"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>Auto-Pilot</span>
                  </Button>

                  {/* Button: Hashtag Directory Generator (Desktop) */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setViewState((prev) => ({
                        ...prev,
                        hashtagModalOpen: true,
                        hashtagModalTargetMsgId: null,
                      }))
                    }
                    className="hidden lg:inline-flex h-7 text-[11px] items-center gap-1 px-2 rounded-md shrink-0 border-pink-500/40 text-pink-400 hover:text-pink-300 hover:bg-pink-500/10 font-mono cursor-pointer transition-all"
                    title="Escanear historial y generar mensaje índice con todos los #hashtags"
                  >
                    <Hash className="w-3.5 h-3.5 text-pink-400" />
                    <span>Índice #</span>
                  </Button>

                  {/* Mode: Multi-Select for Forwarding / Self-Organization (Desktop) */}
                  <Button
                    variant={viewState.isSelectionMode ? "default" : "outline"}
                    size="sm"
                    onClick={() =>
                      setViewState((prev) => ({
                        ...prev,
                        isSelectionMode: !prev.isSelectionMode,
                        selectedMessageIds: prev.isSelectionMode ? [] : prev.selectedMessageIds,
                      }))
                    }
                    className={cn(
                      "hidden sm:inline-flex h-7 text-[11px] items-center gap-1 px-2 rounded-md shrink-0 transition-all font-mono cursor-pointer",
                      viewState.isSelectionMode
                        ? "bg-primary text-primary-foreground font-semibold"
                        : "border-border text-muted-foreground hover:text-foreground hover:bg-secondary/60"
                    )}
                    title="Seleccionar mensajes para reenviar o agrupar"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>
                      {viewState.isSelectionMode ? "Cancelar" : "Seleccionar"}
                    </span>
                  </Button>

                  {/* Responsive Popover for Mobile & Secondary Options */}
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-md hover:bg-muted transition-colors cursor-pointer"
                        title="Más opciones del chat"
                        aria-label="Más opciones del chat"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="end"
                      className="w-56 p-1.5 bg-[#0e121a]/95 backdrop-blur-md border border-border shadow-2xl rounded-xl space-y-0.5 z-50"
                    >
                      <Button variant="ghost"
                        type="button"
                        onClick={() => setViewState((prev) => ({ ...prev, profileModalOpen: true }))}
                        className="h-auto hover:bg-transparent justify-start w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-lg text-foreground hover:bg-secondary/60 transition-colors text-left font-medium cursor-pointer"
                      >
                        <UserIcon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>Perfil del Chat & Info</span>
                      </Button>

                      {activeChat.type === "user" && (
                        <Button variant="ghost"
                          type="button"
                          onClick={openVipModal}
                          className="h-auto hover:bg-transparent justify-start w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-lg text-cyan-400 hover:bg-cyan-500/10 transition-colors text-left font-medium cursor-pointer"
                        >
                          <Key className="w-3.5 h-3.5 shrink-0" />
                          <span>Pase VIP / Invitar a Canal</span>
                        </Button>
                      )}

                      <Button variant="ghost"
                        type="button"
                        onClick={() =>
                          setViewState((prev) => ({ ...prev, isIngestionModalOpen: true }))
                        }
                        className="h-auto hover:bg-transparent justify-start w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-lg text-pink-400 hover:bg-pink-500/10 transition-colors text-left font-medium cursor-pointer"
                      >
                        <DownloadCloud className="w-3.5 h-3.5 shrink-0" />
                        <span>Ingestar TikTok / Reels</span>
                      </Button>

                      <Button variant="ghost"
                        type="button"
                        onClick={() =>
                          setViewState((prev) => ({ ...prev, isFeedWatcherModalOpen: true }))
                        }
                        className="h-auto hover:bg-transparent justify-start w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-lg text-violet-400 hover:bg-violet-500/10 transition-colors text-left font-medium cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5 shrink-0" />
                        <span>Monitor Auto-Pilot Feeds</span>
                      </Button>

                      <Button variant="ghost"
                        type="button"
                        onClick={() =>
                          setViewState((prev) => ({
                            ...prev,
                            hashtagModalOpen: true,
                            hashtagModalTargetMsgId: null,
                          }))
                        }
                        className="h-auto hover:bg-transparent justify-start w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors text-left font-medium cursor-pointer"
                      >
                        <Hash className="w-3.5 h-3.5 text-pink-400 shrink-0" />
                        <span>Directorio de #Hashtags</span>
                      </Button>

                      <Button variant="ghost"
                        type="button"
                        onClick={() =>
                          setViewState((prev) => ({
                            ...prev,
                            isSelectionMode: !prev.isSelectionMode,
                            selectedMessageIds: prev.isSelectionMode ? [] : prev.selectedMessageIds,
                          }))
                        }
                        className="h-auto hover:bg-transparent justify-start w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors text-left font-medium cursor-pointer sm:hidden"
                      >
                        <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {viewState.isSelectionMode ? "Cancelar Selección" : "Seleccionar Mensajes"}
                        </span>
                      </Button>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>

              {/* Selected Messages Action Bar */}
              {viewState.selectedMessageIds.length > 0 && (
                <div className="mx-3 mt-2 p-2 px-3 rounded-lg bg-secondary/90 border border-primary/40 shadow-lg flex items-center justify-between gap-2 shrink-0 animate-in fade-in">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="border-primary/40 text-primary bg-primary/10 text-xs font-mono">
                      {viewState.selectedMessageIds.length} seleccionados
                    </Badge>
                    <Button variant="ghost"
                      type="button"
                      onClick={() => setViewState((prev) => ({ ...prev, selectedMessageIds: [] }))}
                      className="h-auto hover:bg-transparent text-[11px] text-muted-foreground hover:text-foreground underline cursor-pointer"
                    >
                      Desmarcar
                    </Button>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() =>
                        setViewState((prev) => ({
                          ...prev,
                          forwardModalOpen: true,
                          forwardMessageIds: prev.selectedMessageIds,
                        }))
                      }
                      className="h-7 px-2.5 text-xs bg-cyan-600 hover:bg-cyan-500 text-white font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Forward className="w-3.5 h-3.5" />
                      <span>Reenviar ({viewState.selectedMessageIds.length})</span>
                    </Button>

                    {Boolean(activeChat.is_creator || activeChat.is_admin) && (
                      <Button
                        size="sm"
                        onClick={() => setViewState((prev) => ({ ...prev, organizeModalOpen: true }))}
                        className="h-7 px-2.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>Organizar / Álbum</span>
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* Error Banner (shrink-0) */}
              {error && (
                <div className="mx-3 mt-2 p-2 px-3 rounded bg-red-500/10 border border-red-500/20 text-red-300 text-xs flex items-center justify-between shrink-0">
                  <span>{error}</span>
                  <Button aria-label="Cerrar advertencia" variant="ghost"
                    type="button"
                    onClick={clearError}
                    className="h-auto hover:bg-transparent p-0.5 hover:text-white"
                    title="Cerrar advertencia"
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
              )}

              {/* In-Chat Hashtag Search Navigation Bar */}
              {viewState.inChatSearchQuery && (
                <div className="mx-3 mt-2 p-2 px-3 rounded-lg bg-slate-900/95 border border-pink-500/40 shadow-xl flex items-center justify-between gap-3 shrink-0 animate-in fade-in z-20">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="p-1 rounded bg-pink-500/20 text-pink-400 border border-pink-500/30">
                      <Hash className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-mono font-bold text-pink-300 truncate">
                      {viewState.inChatSearchQuery}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {viewState.inChatSearchMatches.length > 0 ? (
                        <>
                          <strong className="text-white">{viewState.inChatSearchIndex + 1}</strong> de{" "}
                          <strong className="text-white">{viewState.inChatSearchMatches.length}</strong>
                        </>
                      ) : (
                        "Buscando en el canal..."
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button aria-label="Coincidencia anterior"
                      variant="ghost"
                      size="sm"
                      disabled={viewState.inChatSearchMatches.length <= 1}
                      onClick={() => handleInChatSearchNavigate("prev")}
                      className="h-6 w-6 p-0 text-slate-300 hover:text-white hover:bg-slate-800"
                      title="Coincidencia anterior"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </Button>
                    <Button aria-label="Siguiente coincidencia"
                      variant="ghost"
                      size="sm"
                      disabled={viewState.inChatSearchMatches.length <= 1}
                      onClick={() => handleInChatSearchNavigate("next")}
                      className="h-6 w-6 p-0 text-slate-300 hover:text-white hover:bg-slate-800"
                      title="Siguiente coincidencia"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </Button>
                    <div className="w-[1px] h-4 bg-slate-800 mx-1" />
                    <Button aria-label="Cerrar búsqueda" variant="ghost"
                      type="button"
                      onClick={handleCloseInChatSearch}
                      className="h-auto hover:bg-transparent p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-400 transition-colors"
                      title="Cerrar búsqueda"
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Pinned Message Banner (Telegram official style) */}
              {viewState.pinnedMessage && (
                <div className="flex items-center justify-between px-3.5 py-1.5 bg-[#0e1726]/95 border-b border-cyan-500/30 backdrop-blur-md z-10 shrink-0 gap-2 shadow-xs transition-all">
                  <div
                    className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer group/pinned py-0.5"
                    onClick={handleJumpToPinnedMessage}
                    title="Hacé click para ir al mensaje fijado"
                  >
                    <div className="w-0.5 h-6 rounded-full bg-cyan-400 shrink-0" />
                    <Pin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <div className="flex flex-col min-w-0 flex-1 leading-tight">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-cyan-400 group-hover/pinned:underline">
                          Mensaje fijado #{viewState.pinnedMessage.id}
                        </span>
                        {viewState.pinnedMessage.media_type && viewState.pinnedMessage.media_type !== "text" && (
                          <Badge
                            variant="outline"
                            className="text-[11px] px-1 py-0 h-3.5 border-cyan-500/40 text-cyan-300 bg-cyan-950/40 uppercase font-mono"
                          >
                            {viewState.pinnedMessage.media_type}
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {viewState.pinnedMessage.text ||
                          (viewState.pinnedMessage.media_type
                            ? `[${viewState.pinnedMessage.media_type.toUpperCase()}]`
                            : "Sin texto")}
                      </p>
                    </div>
                  </div>
                  <Button aria-label="Desfijar mensaje" variant="ghost"
                    type="button"
                    onClick={handleUnpinMessage}
                    className="h-auto hover:bg-transparent p-1 text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10 rounded transition-colors shrink-0 cursor-pointer"
                    title="Desfijar mensaje"
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
              )}

              {/* Message Feed (flex-1 min-h-0 overflow-y-auto for smooth scroll) */}
              <div
                ref={messagesContainerRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                  const isUp = distanceToBottom > 100;
                  if (isUp !== isScrolledUp) {
                    setIsScrolledUp(isUp);
                  }

                  if (distanceToBottom <= 20 && activeChat && activeChat.unread_count > 0) {
                    markAsRead(activeChat.id);
                  }

                  // Upward infinite scroll pagination: load older messages when scrolling near top
                  if (
                    el.scrollTop < 120 &&
                    !isLoadingOlderMessages &&
                    activeChat &&
                    hasMoreOlderMessages[activeChat.id] !== false
                  ) {
                    const prevScrollHeight = el.scrollHeight;
                    const prevScrollTop = el.scrollTop;
                    loadOlderMessages(activeChat.id).then((loaded) => {
                      if (loaded) {
                        requestAnimationFrame(() => {
                          const delta = el.scrollHeight - prevScrollHeight;
                          el.scrollTop = prevScrollTop + delta;
                        });
                      }
                    });
                  }
                }}
                className="relative flex-1 min-h-0 p-3 sm:p-4 overflow-y-auto space-y-2 flex flex-col bg-[#0b121e]/40 dark:bg-[#0c1422]"
              >
                {/* Older Messages Loading Indicator */}
                {isLoadingOlderMessages && (
                  <div className="py-2 text-center text-xs text-muted-foreground flex items-center justify-center gap-2 shrink-0 bg-secondary/30 rounded-md mx-4 animate-in fade-in">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                    <span>Cargando mensajes anteriores...</span>
                  </div>
                )}

                {/* Beginning of History Indicator */}
                {!isLoadingOlderMessages &&
                  activeChat &&
                  hasMoreOlderMessages[activeChat.id] === false &&
                  activeMessages.length > 0 && (
                    <div className="text-center my-2 shrink-0">
                      <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-slate-900/60 border border-slate-800 text-slate-500">
                        Inicio del historial de la conversación
                      </span>
                    </div>
                  )}

                <div className="text-center my-1 shrink-0">
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-900 border border-white/5 text-zinc-400">
                    Cifrado y transmitido a través de Telegram MTProto
                  </span>
                </div>

                {isLoadingMessages ? (
                  <ChatMessagesSkeleton count={6} />
                ) : activeMessages.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-zinc-500">
                    <p className="text-xs">No hay mensajes recientes en esta conversación.</p>
                  </div>
                ) : (
                  activeMessages.map((msg, index) => {
                    const isEditingThis = editingMessage?.id === msg.id;
                    const isUnreadDividerHere = index === firstUnreadIndex;

                    return (
                      <React.Fragment key={msg.id}>
                        {isUnreadDividerHere && (
                          <div
                            ref={unreadDividerRef}
                            className="flex items-center justify-center my-3 gap-3 shrink-0"
                          >
                            <div className="flex-1 border-t border-cyan-500/30" />
                            <span className="px-3 py-0.5 text-[11px] font-mono font-medium text-cyan-300 bg-cyan-950/80 border border-cyan-500/40 rounded-full shadow-md flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                              Mensajes no leídos
                            </span>
                            <div className="flex-1 border-t border-cyan-500/30" />
                          </div>
                        )}

                        <MessageBubble
                          msg={msg}
                          chatType={activeChat?.type}
                          readOutboxMaxId={activeChat?.read_outbox_max_id}
                          accountId={selectedAccountId}
                          isHighlighted={viewState.highlightedMessageId === msg.id}
                          isSelectionMode={viewState.isSelectionMode}
                          isSelected={viewState.selectedMessageIds.includes(msg.id)}
                          isEditing={isEditingThis}
                          editText={viewState.editText}
                          onToggleSelect={(id) =>
                            setViewState((prev) => {
                              const exists = prev.selectedMessageIds.includes(id);
                              return {
                                ...prev,
                                selectedMessageIds: exists
                                  ? prev.selectedMessageIds.filter((x) => x !== id)
                                  : [...prev.selectedMessageIds, id],
                              };
                            })
                          }
                          onLongPressStart={handleStartLongPress}
                          onLongPressCancel={handleCancelLongPress}
                          onForward={(id) =>
                            setViewState((prev) => ({ ...prev, forwardModalOpen: true, forwardMessageIds: [id] }))
                          }
                          onPin={(target) => setViewState((prev) => ({ ...prev, pinConfirmTargetMsg: target }))}
                          onStartEdit={handleStartEdit}
                          onOpenHashtagIndex={(id) =>
                            setViewState((prev) => ({ ...prev, hashtagModalOpen: true, hashtagModalTargetMsgId: id }))
                          }
                          onDelete={(id) => setViewState((prev) => ({ ...prev, deleteMessageTargetId: id }))}
                          onOpenPreview={(target) => setViewState((prev) => ({ ...prev, previewModalMsg: target }))}
                          onEditTextChange={(value) => setViewState((prev) => ({ ...prev, editText: value }))}
                          onSaveEdit={handleSaveEdit}
                          onCancelEdit={() => setEditingMessage(null)}
                          onTelegramAction={handleTelegramActionClick}
                          onMessagePermalink={handleMessagePermalinkClick}
                          onHashtagClick={handleHashtagClick}
                          onBotButtonClick={handleBotButtonClick}
                        />
                    </React.Fragment>
                    );
                  })
                )}
                <div ref={messagesEndRef} />

                {/* Floating Scroll-to-Bottom Button */}
                {isScrolledUp && (
                  <Button variant="ghost"
                    type="button"
                    onClick={() => {
                      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
                      if (activeChat && activeChat.unread_count > 0) {
                        markAsRead(activeChat.id);
                      }
                      setIsScrolledUp(false);
                    }}
                    className="h-auto hover:bg-transparent sticky bottom-2 self-end mr-2 z-20 p-2 rounded-full bg-card border border-primary/40 text-primary shadow-2xl hover:bg-muted transition-all flex items-center gap-1.5 backdrop-blur-md group"
                    title="Ir a los mensajes más recientes"
                  >
                    <ChevronDown className="w-4 h-4 group-hover:translate-y-0.5 transition-transform" />
                    {activeChat.unread_count > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full text-[11px] font-mono font-bold bg-primary text-primary-foreground">
                        {activeChat.unread_count}
                      </span>
                    )}
                  </Button>
                )}
              </div>

              {selectedFile && (
                <FileAttachmentBanner
                  file={selectedFile}
                  previewUrl={filePreviewUrl}
                  onRemove={() => setSelectedFile(null)}
                />
              )}

              <MessageComposer
                canPost={activeChat.can_post !== false}
                text={inputText}
                selectedFile={selectedFile}
                isUploading={isUploading}
                onTextChange={setInputText}
                onSubmit={handleSend}
                onFileSelected={setSelectedFile}
                onOpenIngestion={() =>
                  setViewState((prev) => ({ ...prev, isIngestionModalOpen: true }))
                }
              />
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-zinc-500">
              <ShieldAlert className="w-8 h-8 mb-2 opacity-40 text-cyan-400" />
              <p className="text-xs">Seleccioná un chat de la lista para ver el historial.</p>
            </div>
          )}
        </section>
      </div>

      <VipAccessDialog
        modal={viewState.vipModal}
        chat={activeChat}
        channels={viewState.channels}
        isSubmitting={viewState.isSubmitting}
        onChange={(patch) =>
          setViewState((s) => ({ ...s, vipModal: s.vipModal ? { ...s.vipModal, ...patch } : null }))
        }
        onClose={() => setViewState((s) => ({ ...s, vipModal: null }))}
        onConfirm={handleConfirmVipModal}
      />

      <UserVipMembershipsDialog
        open={viewState.showUserVipPopover}
        chatTitle={activeChat?.title || ""}
        memberships={viewState.userMemberships}
        channels={viewState.channels}
        onOpenChange={(open) => setViewState((s) => ({ ...s, showUserVipPopover: open }))}
      />

      <DeleteMessageDialog
        open={viewState.deleteMessageTargetId !== null}
        onCancel={() => setViewState((prev) => ({ ...prev, deleteMessageTargetId: null }))}
        onConfirm={async () => {
          const targetId = viewState.deleteMessageTargetId;
          setViewState((prev) => ({ ...prev, deleteMessageTargetId: null }));
          if (targetId !== null) {
            await deleteMessage(targetId);
          }
        }}
      />

      {/* Organize / Batch Tagging & Album Repack Modal */}
      {activeChat && viewState.organizeModalOpen && (
        <OrganizeChannelModal
          isOpen={viewState.organizeModalOpen}
          onClose={() => setViewState((prev) => ({ ...prev, organizeModalOpen: false }))}
          sourceChannelId={activeChat.id}
          selectedMessages={chatSelectedMessagesList}
          channels={chats.map((c) => ({
            id: c.id,
            title: c.title,
            username: c.username || null,
            can_post: c.can_post ?? true,
            type: c.type,
            account_id: c.account_id,
          }))}
          selectedTargetId={activeChat.id}
          onSuccess={() => {
            setViewState((prev) => ({
              ...prev,
              selectedMessageIds: [],
              isSelectionMode: false,
            }));
            refreshActiveMessages();
          }}
        />
      )}

      {viewState.previewModalMsg && activeChat && (
        <CinemaMediaViewer
          msg={viewState.previewModalMsg}
          chat={activeChat}
          accountId={selectedAccountId}
          index={previewIndex}
          total={previewableMessages.length}
          hasPrev={hasPrevPreview}
          hasNext={hasNextPreview}
          isSelected={viewState.selectedMessageIds.includes(viewState.previewModalMsg.id)}
          onPrev={handlePrevPreview}
          onNext={handleNextPreview}
          onClose={() => setViewState((prev) => ({ ...prev, previewModalMsg: null }))}
          onToggleSelect={(msgId) =>
            setViewState((prev) => {
              const exists = prev.selectedMessageIds.includes(msgId);
              return {
                ...prev,
                isSelectionMode: true,
                selectedMessageIds: exists
                  ? prev.selectedMessageIds.filter((id) => id !== msgId)
                  : [...prev.selectedMessageIds, msgId],
              };
            })
          }
        />
      )}

      {/* Multi-Channel Broadcast Message Modal */}
      {viewState.broadcastModalOpen && (
        <BroadcastMessageModal
          isOpen={viewState.broadcastModalOpen}
          onClose={() => setViewState((s) => ({ ...s, broadcastModalOpen: false }))}
          availableTargets={chats.map((c) => ({
            id: c.id,
            title: c.title,
            username: c.username || null,
            type: c.type,
            can_post: c.can_post ?? true,
            is_creator: c.is_creator,
            is_admin: c.is_admin,
            participants_count: c.participants_count,
            status_text: c.status_text,
            avatar_color: c.avatar_color,
            account_id: c.account_id,
          }))}
          defaultAccountId={selectedAccountId}
          onSuccess={() => {
            loadDialogs(false);
          }}
        />
      )}

      {/* Multi-Platform Media Ingestor Modal (TikTok / Reels / Shorts) */}
      <MediaIngestionModal
        isOpen={viewState.isIngestionModalOpen}
        onClose={() => setViewState((s) => ({ ...s, isIngestionModalOpen: false }))}
        channels={destinationChannels}
        selectedTargetId={activeChat?.id || null}
        defaultAccountId={selectedAccountId || activeChat?.account_id || null}
        onSuccess={() => {
          if (activeChat) {
            selectChat(activeChat.id);
          }
          loadDialogs(false);
        }}
      />

      {/* Auto-Pilot Feeds Watcher Modal */}
      <FeedWatcherModal
        isOpen={viewState.isFeedWatcherModalOpen}
        onClose={() => setViewState((s) => ({ ...s, isFeedWatcherModalOpen: false }))}
        channels={destinationChannels}
        selectedTargetId={activeChat?.id || null}
      />

      {/* Forward Messages Modal */}
      <ForwardMessagesModal
        isOpen={viewState.forwardModalOpen}
        onClose={() =>
          setViewState((s) => ({ ...s, forwardModalOpen: false, forwardMessageIds: [] }))
        }
        sourceChatId={activeChat?.id || 0}
        messageIds={viewState.forwardMessageIds}
        channels={destinationChannels}
        accountId={selectedAccountId || activeChat?.account_id || null}
        onSuccess={() => {
          setViewState((s) => ({
            ...s,
            selectedMessageIds: [],
            isSelectionMode: false,
          }));
          loadDialogs(false);
          refreshActiveMessages();
        }}
      />

      {/* Join Invite Modal */}
      <JoinInviteModal
        isOpen={Boolean(viewState.inviteUrlToJoin)}
        onClose={() => setViewState((s) => ({ ...s, inviteUrlToJoin: null }))}
        inviteUrl={viewState.inviteUrlToJoin || ""}
        accountId={selectedAccountId || activeChat?.account_id || null}
        onJoined={(chatId) => {
          loadDialogs(false);
          if (chatId) {
            selectChat(chatId);
          }
        }}
      />

      {/* Chat Profile / Details Modal */}
      <ChatProfileModal
        isOpen={viewState.profileModalOpen}
        onClose={() => setViewState((s) => ({ ...s, profileModalOpen: false }))}
        chat={activeChat || null}
        accountId={selectedAccountId || activeChat?.account_id || null}
        onAvatarUpdated={() => {
          loadDialogs(false);
        }}
      />

      {/* Hashtag Directory Generator Modal */}
      {activeChat && (
        <HashtagDirectoryModal
          isOpen={viewState.hashtagModalOpen}
          onClose={() =>
            setViewState((s) => ({
              ...s,
              hashtagModalOpen: false,
              hashtagModalTargetMsgId: null,
            }))
          }
          chatId={activeChat.id}
          chatTitle={activeChat.title}
          accountId={selectedAccountId || activeChat?.account_id || null}
          targetMessageId={viewState.hashtagModalTargetMsgId}
          onPublish={handlePublishDirectory}
          onEditMessage={async (targetMsgId, text) => {
            await editMessage(targetMsgId, text, selectedAccountId || activeChat?.account_id || null);
          }}
          onLoadDraft={handleLoadDraftDirectory}
          onSelectHashtag={(tag) => handleHashtagClick(tag, viewState.hashtagModalTargetMsgId || undefined)}
        />
      )}

      {/* Confirm Pin Message Dialog */}
      <ConfirmDialog
        isOpen={Boolean(viewState.pinConfirmTargetMsg)}
        onClose={() => setViewState((prev) => ({ ...prev, pinConfirmTargetMsg: null }))}
        onConfirm={handleConfirmPin}
        title="¿Fijar mensaje en la ventana del chat?"
        description={`¿Deseas fijar el mensaje #${viewState.pinConfirmTargetMsg?.id} en la parte superior para todos los miembros? Podrás hacer clic en él en cualquier momento para ir a su posición.`}
        confirmLabel="Fijar mensaje"
        variant="default"
      />
    </div>
  );
};