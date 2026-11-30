import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Send,
  Users,
  Radio,
  User as UserIcon,
  CheckCheck,
  MoreVertical,
  ShieldAlert,
  Loader2,
  RefreshCw,
  Paperclip,
  Trash2,
  Pencil,
  X,
  FileVideo,
  Image as ImageIcon,
  FileText,
  Check,
  Play,
  Lock,
  Maximize2,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  UserPlus,
  Key,
  CheckSquare,
  Square,
  Tag,
  Crown,
  DownloadCloud,
  Forward,
  ExternalLink,
  Hash,
  Pin,
} from "lucide-react";
import { ConfirmDialog } from "@/shared/components/ui/confirm-dialog";
import { createPortal } from "react-dom";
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
import { ChannelMessageItem, Channel } from "@/features/migration/domain/types";
import { cn } from "@/shared/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { channelApi, ManagedChannel, VipMembership } from "@/features/channels/infrastructure/channelApi";
import { ChatListSkeleton, ChatMessagesSkeleton } from "@/shared/components/ui/skeleton";

interface ChatMediaThumbnailProps {
  chatId: number;
  messageId: number;
  mediaType: "video" | "photo" | "document" | "text" | undefined;
  accountId?: number | null;
  text?: string;
  onOpenViewer?: () => void;
}

const ChatMediaThumbnail: React.FC<ChatMediaThumbnailProps> = ({
  chatId,
  messageId,
  mediaType,
  accountId,
  text,
  onOpenViewer,
}) => {
  const [loaded, setLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [isPlayingInline, setIsPlayingInline] = useState(false);

  const thumbUrl = `/api/dialogs/${chatId}/messages/${messageId}/thumbnail${
    accountId ? `?account_id=${accountId}` : ""
  }`;

  const videoUrl = `/api/dialogs/${chatId}/messages/${messageId}/video${
    accountId ? `?account_id=${accountId}` : ""
  }`;

  // If playing inline, render HTML5 video player inside the chat bubble
  if (mediaType === "video" && isPlayingInline) {
    return (
      <div className="relative mb-0 rounded-t-[17px] overflow-hidden bg-black border-b border-white/10 shadow-xl group/video w-full">
        <video
          src={videoUrl}
          poster={thumbUrl}
          controls
          autoPlay
          playsInline
          className="w-full max-h-[380px] min-h-[220px] sm:min-h-[260px] object-cover bg-black"
        />
        {/* Top-right overlay actions: expand to modal or close inline */}
        <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover/video:opacity-100 transition-opacity bg-black/70 backdrop-blur-md rounded-md p-0.5 border border-white/10 z-10">
          <button
            type="button"
            onClick={() => (onOpenViewer ? onOpenViewer() : setShowModal(true))}
            title="Ampliar video (Pantalla completa / visor de cine)"
            className="p-1 hover:text-cyan-400 text-zinc-300 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsPlayingInline(false)}
            title="Detener reproducción inline"
            className="p-1 hover:text-red-400 text-zinc-300 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Modal if user clicks expand while playing inline */}
        {showModal &&
          createPortal(
            <div
              className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
              onClick={() => setShowModal(false)}
            >
              <div
                className="bg-card border border-border rounded-md max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl space-y-4 p-5 text-card-foreground"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-foreground font-mono">
                      Mensaje #{messageId}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-mono uppercase bg-primary/10 text-primary border border-primary/20 font-semibold">
                      Video
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="text-muted-foreground hover:text-foreground p-1 rounded-sm hover:bg-muted transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Video Player in Modal */}
                <div className="relative w-full min-h-[320px] max-h-[65vh] rounded-md overflow-hidden bg-black border border-border flex items-center justify-center">
                  <video
                    src={videoUrl}
                    poster={thumbUrl}
                    controls
                    autoPlay
                    playsInline
                    className="max-h-[65vh] w-auto max-w-full object-contain rounded-lg"
                  />
                </div>

                {text && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                      Texto / Descripción:
                    </span>
                    <p className="text-xs text-foreground bg-secondary/60 p-3 rounded-lg border border-border whitespace-pre-wrap max-h-36 overflow-y-auto">
                      {text}
                    </p>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowModal(false)}
                    className="h-8 text-xs px-4 border-border bg-secondary text-secondary-foreground hover:bg-muted"
                  >
                    Cerrar
                  </Button>
                </div>
              </div>
            </div>,
            document.body
          )}
      </div>
    );
  }

  return (
    <div className="relative mb-0 rounded-t-[17px] overflow-hidden bg-black/80 group/preview shadow-inner w-full">
      {!loaded && !hasError && (
        <div className="w-full h-56 bg-secondary/60 animate-pulse flex items-center justify-center text-muted-foreground">
          <Loader2 className="w-6 h-6 text-primary/60 animate-spin" />
        </div>
      )}

      {hasError ? (
        <div className="w-full h-48 bg-secondary/80 border border-border flex flex-col items-center justify-center gap-1.5 text-muted-foreground p-4 text-center">
          {mediaType === "video" ? (
            <div className="w-12 h-12 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center mb-1">
              <Play className="w-6 h-6 text-primary fill-primary ml-0.5" />
            </div>
          ) : (
            <ImageIcon className="w-10 h-10 text-emerald-500/50 mb-1" />
          )}
          <span className="text-xs font-medium text-foreground">
            {mediaType === "video" ? "Video de Telegram" : "Foto de Telegram"}
          </span>
          <span className="text-[11px] font-mono text-muted-foreground">
            Miniatura no provista por el remitente
          </span>
        </div>
      ) : (
        <img
          src={thumbUrl}
          alt={mediaType === "video" ? "Vista previa de video" : "Foto"}
          className={cn(
            "w-full max-h-[380px] min-h-[220px] sm:min-h-[260px] object-cover rounded-t-[17px] transition-all duration-300 group-hover/preview:scale-[1.02] cursor-pointer",
            !loaded ? "opacity-0" : "opacity-100"
          )}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={() => setHasError(true)}
          onClick={() => {
            if (onOpenViewer) {
              onOpenViewer();
            } else if (mediaType === "video") {
              setIsPlayingInline(true);
            } else {
              setShowModal(true);
            }
          }}
        />
      )}

      {/* Type badge overlay */}
      <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 backdrop-blur-md text-[11px] font-mono flex items-center gap-1.5 text-white border border-white/10 shadow-sm pointer-events-none">
        {mediaType === "video" ? (
          <>
            <FileVideo className="w-3 h-3 text-cyan-400" />
            <span>Video</span>
          </>
        ) : (
          <>
            <ImageIcon className="w-3 h-3 text-emerald-400" />
            <span>Foto</span>
          </>
        )}
      </div>

      {/* Top right Expand Button overlay */}
      {loaded && !hasError && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (onOpenViewer) {
              onOpenViewer();
            } else {
              setShowModal(true);
            }
          }}
          title="Ver en pantalla completa / visor de cine"
          className="absolute top-2 right-2 p-1 rounded bg-black/70 backdrop-blur-md text-zinc-300 hover:text-cyan-400 border border-white/10 opacity-0 group-hover/preview:opacity-100 transition-opacity cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Centered Telegram-style Circular Play Button for Videos when loaded */}
      {mediaType === "video" && loaded && !hasError && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsPlayingInline(true);
            }}
            title="Reproducir video inline"
            className="w-14 h-14 rounded-full bg-black/60 backdrop-blur-md text-white border border-white/20 shadow-2xl flex items-center justify-center cursor-pointer pointer-events-auto group-hover/preview:scale-110 transition-transform active:scale-95"
          >
            <Play className="w-6 h-6 fill-white ml-0.5" />
          </button>
        </div>
      )}

      {/* Lightbox Modal (Full image uncropped preview or Video Player) */}
      {showModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={() => setShowModal(false)}
          >
            <div
              className="bg-card border border-border rounded-md max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl space-y-4 p-5 text-card-foreground"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-foreground font-mono">
                    Mensaje #{messageId}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-mono uppercase bg-primary/10 text-primary border border-primary/20 font-semibold">
                    {mediaType}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="text-muted-foreground hover:text-foreground p-1 rounded-sm hover:bg-muted transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Full Media Contain: Video Player or Image */}
              <div className="relative w-full min-h-[300px] max-h-[65vh] rounded-md overflow-hidden bg-black/95 border border-border flex items-center justify-center">
                {mediaType === "video" ? (
                  <video
                    src={videoUrl}
                    poster={thumbUrl}
                    controls
                    autoPlay
                    playsInline
                    className="max-h-[65vh] w-auto max-w-full object-contain rounded-lg"
                  />
                ) : (
                  <img
                    src={thumbUrl}
                    alt="Vista previa completa"
                    className="max-h-[65vh] w-auto max-w-full object-contain"
                  />
                )}
              </div>

              {text && (
                <div className="space-y-1">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                    Texto / Descripción:
                  </span>
                  <p className="text-xs text-foreground bg-secondary/60 p-3 rounded-lg border border-border whitespace-pre-wrap max-h-36 overflow-y-auto">
                    {text}
                  </p>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowModal(false)}
                  className="h-8 text-xs px-4 border-border bg-secondary text-secondary-foreground hover:bg-muted"
                >
                  Cerrar
                </Button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

const renderFormattedMessageText = (
  text: string,
  onTelegramLinkClick: (url: string) => void,
  onMessagePermalinkClick?: (url: string) => void,
  onHashtagClick?: (tag: string, sourceMessageId?: number) => void,
  sourceMessageId?: number
) => {
  if (!text) return null;

  const urlRegex = /(https?:\/\/[^\s]+|t\.me\/[^\s]+|\+[a-zA-Z0-9_-]{8,})/gi;
  const parts = text.split(urlRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    const isTg =
      part.startsWith("+") ||
      part.includes("t.me/") ||
      part.includes("telegram.me/");

    const isHttp = /^https?:\/\//i.test(part);

    if (isTg || isHttp) {
      const fullUrl = part.startsWith("t.me/")
        ? `https://${part}`
        : part.startsWith("+")
        ? `https://t.me/${part}`
        : part;

      if (isTg) {
        // Telegram Message Permalink (e.g. t.me/canal/123 or t.me/c/123/456)
        const isMessagePermalink = /(?:(?:https?:\/\/)?(?:t\.me|telegram\.me)\/(?:c\/\d+|[a-zA-Z0-9_]{4,})\/\d+)/i.test(fullUrl);

        if (isMessagePermalink && onMessagePermalinkClick) {
          const msgMatch = fullUrl.match(/\d+$/);
          const msgNum = msgMatch ? msgMatch[0] : null;

          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMessagePermalinkClick(fullUrl);
              }}
              className="inline-flex items-center gap-1 font-mono text-cyan-300 hover:text-cyan-100 underline underline-offset-2 font-semibold bg-cyan-950/70 hover:bg-cyan-900/80 px-1.5 py-0.5 rounded transition-colors cursor-pointer select-text mx-0.5 border border-cyan-500/40 shadow-xs"
              title={`Saltar al mensaje ${msgNum ? `#${msgNum}` : ""} en Telegram Hub`}
            >
              <span>{part}</span>
              <ExternalLink className="w-2.5 h-2.5 inline shrink-0 opacity-80" />
            </button>
          );
        }

        return (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTelegramLinkClick(fullUrl);
            }}
            className="inline-flex items-center gap-1 font-mono text-cyan-400 hover:text-cyan-300 underline underline-offset-2 font-medium bg-cyan-500/10 hover:bg-cyan-500/20 px-1 py-0.5 rounded transition-colors cursor-pointer select-text mx-0.5"
            title="Abrir o unirse en Telegram Hub"
          >
            <span>{part}</span>
            <ExternalLink className="w-2.5 h-2.5 inline shrink-0 opacity-70" />
          </button>
        );
      }

      return (
        <a
          key={idx}
          href={fullUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-primary hover:text-primary/80 underline underline-offset-2 transition-colors inline-flex items-center gap-0.5"
        >
          <span>{part}</span>
          <ExternalLink className="w-2.5 h-2.5 inline shrink-0 opacity-60" />
        </a>
      );
    }

    // Process non-URL parts for hashtags and bold markdown (**text**)
    const tokenRegex = /(#[a-zA-Z0-9_ñáéíóúÁÉÍÓÚ]+|\*\*.*?\*\*)/g;
    const subParts = part.split(tokenRegex);

    return (
      <React.Fragment key={idx}>
        {subParts.map((subPart, subIdx) => {
          if (!subPart) return null;

          if (subPart.startsWith("#") && /^#[a-zA-Z0-9_ñáéíóúÁÉÍÓÚ]+$/.test(subPart)) {
            return (
              <button
                key={`${idx}-${subIdx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onHashtagClick) {
                    onHashtagClick(subPart, sourceMessageId);
                  }
                }}
                className="inline-flex items-center text-pink-400 hover:text-pink-300 font-semibold hover:underline cursor-pointer px-1 py-0.2 rounded hover:bg-pink-500/15 transition-colors font-mono select-text mx-0.5 border border-pink-500/20 bg-pink-500/5"
                title={`Buscar ${subPart} en este chat`}
              >
                {subPart}
              </button>
            );
          }

          if (subPart.startsWith("**") && subPart.endsWith("**") && subPart.length >= 4) {
            const inner = subPart.slice(2, -2);
            if (inner.startsWith("#") && /^#[a-zA-Z0-9_ñáéíóúÁÉÍÓÚ]+$/.test(inner)) {
              return (
                <button
                  key={`${idx}-${subIdx}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onHashtagClick) {
                      onHashtagClick(inner);
                    }
                  }}
                  className="inline-flex items-center text-pink-400 hover:text-pink-300 font-bold hover:underline cursor-pointer px-1 py-0.2 rounded hover:bg-pink-500/20 transition-colors font-mono select-text mx-0.5 border border-pink-500/30 bg-pink-500/10"
                  title={`Buscar ${inner} en este chat`}
                >
                  {inner}
                </button>
              );
            }
            return (
              <strong key={`${idx}-${subIdx}`} className="font-semibold text-foreground">
                {inner}
              </strong>
            );
          }

          return <React.Fragment key={`${idx}-${subIdx}`}>{subPart}</React.Fragment>;
        })}
      </React.Fragment>
    );
  });
};

interface VipModalState {
  isOpen: boolean;
  channelId: number;
  durationDays: number;
  directInvite: boolean;
  autoSendDm: boolean;
  feedback: { message: string; type: "success" | "error" } | null;
}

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

  const fileInputRef = useRef<HTMLInputElement>(null);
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

  // Keyboard navigation for cinema media viewer (ArrowLeft, ArrowRight, Escape)
  useEffect(() => {
    if (!viewState.previewModalMsg) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setViewState((prev) => ({ ...prev, previewModalMsg: null }));
      } else if (e.key === "ArrowLeft" && hasPrevPreview) {
        handlePrevPreview();
      } else if (e.key === "ArrowRight" && hasNextPreview) {
        handleNextPreview();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewState.previewModalMsg, hasPrevPreview, hasNextPreview]);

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

  const channelCount = chats.filter((c) => c.type === "channel").length;
  const groupCount = chats.filter((c) => c.type === "group").length;
  const userCount = chats.filter((c) => c.type === "user").length;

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

  const getChatIcon = (type: "user" | "group" | "channel") => {
    switch (type) {
      case "group":
        return <Users className="w-3.5 h-3.5" />;
      case "channel":
        return <Radio className="w-3.5 h-3.5" />;
      default:
        return <UserIcon className="w-3.5 h-3.5" />;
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
                  <button
                    key={acc.id}
                    onClick={() => setSelectedAccountId(acc.id)}
                    className={cn(
                      "px-2.5 py-1 text-xs rounded-md font-medium transition-all cursor-pointer",
                      isActive
                        ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary/60"
                    )}
                  >
                    {acc.name}
                  </button>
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
        <aside
          className={cn(
            "md:col-span-5 lg:col-span-4 xl:col-span-3 border-r border-border flex flex-col bg-card h-full min-h-0 overflow-hidden",
            activeChatId ? "hidden md:flex" : "flex"
          )}
        >
          {/* Search Bar (shrink-0) */}
          <div className="p-2.5 border-b border-border shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Buscar chats o canales..."
                className="w-full bg-secondary/60 border border-border rounded-md pl-8 pr-2.5 py-1.5 h-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
                aria-label="Buscar chats"
              />
            </div>
          </div>

          {/* Category Filter Pills (shrink-0) */}
          <div className="flex items-center gap-1 p-2 px-2.5 border-b border-border shrink-0 bg-secondary/30 overflow-x-auto text-[11px] no-scrollbar">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={cn(
                "px-2 py-0.5 rounded font-medium transition-colors shrink-0",
                categoryFilter === "all"
                  ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                  : "text-muted-foreground hover:text-foreground bg-secondary/60"
              )}
            >
              Todos ({chats.length})
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter("channel")}
              className={cn(
                "px-2 py-0.5 rounded font-medium transition-colors shrink-0 flex items-center gap-1",
                categoryFilter === "channel"
                  ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                  : "text-muted-foreground hover:text-foreground bg-secondary/60"
              )}
            >
              <Radio className="w-3 h-3" />
              Canales ({channelCount})
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter("group")}
              className={cn(
                "px-2 py-0.5 rounded font-medium transition-colors shrink-0 flex items-center gap-1",
                categoryFilter === "group"
                  ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                  : "text-muted-foreground hover:text-foreground bg-secondary/60"
              )}
            >
              <Users className="w-3 h-3" />
              Grupos ({groupCount})
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter("user")}
              className={cn(
                "px-2 py-0.5 rounded font-medium transition-colors shrink-0 flex items-center gap-1",
                categoryFilter === "user"
                  ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                  : "text-muted-foreground hover:text-foreground bg-secondary/60"
              )}
            >
              <UserIcon className="w-3 h-3" />
              Directos ({userCount})
            </button>
          </div>

          {/* List of Chats (flex-1 min-h-0 overflow-y-auto for flawless scrolling) */}
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/40">
            {isLoadingDialogs && chats.length === 0 ? (
              <ChatListSkeleton count={8} />
            ) : filteredChats.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No se encontraron conversaciones
              </div>
            ) : (
              <>
                {filteredChats.map((chat) => {
                  const isActive = chat.id === activeChat?.id;
                  return (
                    <button
                      key={chat.id}
                      onClick={() => selectChat(chat.id)}
                      className={cn(
                        "w-full text-left p-2.5 px-3 transition-all flex items-start gap-2.5 hover:bg-muted/50",
                        isActive && "bg-primary/10 border-l-2 border-primary"
                      )}
                    >
                      <ChatAvatar
                        id={chat.id}
                        title={chat.title}
                        avatarColor={chat.avatar_color}
                        accountId={selectedAccountId || chat.account_id}
                        className="w-8 h-8 rounded-md"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold text-foreground truncate flex-1 min-w-0">
                            {chat.title || "Sin título"}
                          </span>
                          <span className="text-[11px] text-muted-foreground font-mono shrink-0 ml-1">
                            {chat.last_message_date}
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-0.5 gap-2">
                          <p className="text-[11px] text-muted-foreground truncate flex-1 min-w-0">
                            {chat.last_message || "Sin mensajes"}
                          </p>
                          {chat.unread_count > 0 && (
                            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-primary text-primary-foreground font-bold shrink-0">
                              {chat.unread_count}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            <div className="flex items-center gap-1 text-[11px] text-muted-foreground font-mono uppercase shrink-0">
                              {getChatIcon(chat.type)}
                              <span>{chat.type}</span>
                            </div>
                            {chat.is_creator && (
                              <span className="px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold bg-amber-500/15 text-amber-500 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1 shrink-0">
                                <Crown className="w-2.5 h-2.5 shrink-0" />
                                <span>{chat.type === "channel" ? "Canal Propio" : "Grupo Propio"}</span>
                              </span>
                            )}
                            {!chat.is_creator && chat.is_admin && (
                              <span className="px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold bg-primary/15 text-primary border border-primary/30 shrink-0">
                                Admin
                              </span>
                            )}
                          </div>
                          {chat.can_post === false && (
                            <span className="px-1.5 py-0.2 rounded text-[11px] font-mono font-medium bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 shrink-0">
                              Solo Lectura
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}

                {/* Load More Button inside scroll container */}
                {hasMoreDialogs && (
                  <div className="p-2.5 text-center bg-secondary/30 border-t border-border">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={loadMoreDialogs}
                      disabled={isLoadingMoreDialogs}
                      className="w-full text-xs text-primary hover:text-primary hover:bg-primary/10 h-7"
                    >
                      {isLoadingMoreDialogs ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin mr-1.5" />
                          Cargando más...
                        </>
                      ) : (
                        "Cargar más conversaciones (+50)"
                      )}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Aside Footer info (shrink-0) */}
          <div className="p-2 px-3 border-t border-border text-[11px] text-muted-foreground font-mono flex items-center justify-between shrink-0 bg-secondary/30">
            <span>{filteredChats.length} conversaciones</span>
            <button
              type="button"
              onClick={() => loadDialogs(true)}
              className="hover:text-primary flex items-center gap-1 transition-colors"
            >
              <RefreshCw className={cn("w-3 h-3", isLoadingDialogs && "animate-spin text-primary")} />
              Recargar
            </button>
          </div>
        </aside>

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
                  <button
                    type="button"
                    onClick={() => selectChat(0)}
                    className="md:hidden p-1.5 -ml-1 text-muted-foreground hover:text-foreground rounded-md hover:bg-muted transition-colors shrink-0"
                    title="Volver a la lista de chats"
                    aria-label="Volver a la lista de chats"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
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
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewState((s) => ({
                                ...s,
                                showUserVipPopover: !s.showUserVipPopover,
                              }));
                            }}
                            className="hidden sm:inline-flex text-[11px] text-primary font-mono items-center gap-1 px-1.5 py-0.2 rounded bg-primary/15 border border-primary/30 hover:bg-primary/25 transition-colors font-semibold cursor-pointer shrink-0"
                            title="Click para ver los canales/grupos VIP asociados a este usuario"
                          >
                            <Key className="w-2.5 h-2.5 text-primary" />
                            <span>{viewState.userMemberships.length} VIP</span>
                          </button>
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
                      <button
                        type="button"
                        onClick={() => setViewState((prev) => ({ ...prev, profileModalOpen: true }))}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-lg text-foreground hover:bg-secondary/60 transition-colors text-left font-medium cursor-pointer"
                      >
                        <UserIcon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>Perfil del Chat & Info</span>
                      </button>

                      {activeChat.type === "user" && (
                        <button
                          type="button"
                          onClick={openVipModal}
                          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-lg text-cyan-400 hover:bg-cyan-500/10 transition-colors text-left font-medium cursor-pointer"
                        >
                          <Key className="w-3.5 h-3.5 shrink-0" />
                          <span>Pase VIP / Invitar a Canal</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setViewState((prev) => ({ ...prev, isIngestionModalOpen: true }))
                        }
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-lg text-pink-400 hover:bg-pink-500/10 transition-colors text-left font-medium cursor-pointer"
                      >
                        <DownloadCloud className="w-3.5 h-3.5 shrink-0" />
                        <span>Ingestar TikTok / Reels</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setViewState((prev) => ({ ...prev, isFeedWatcherModalOpen: true }))
                        }
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-lg text-violet-400 hover:bg-violet-500/10 transition-colors text-left font-medium cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5 shrink-0" />
                        <span>Monitor Auto-Pilot Feeds</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setViewState((prev) => ({
                            ...prev,
                            hashtagModalOpen: true,
                            hashtagModalTargetMsgId: null,
                          }))
                        }
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors text-left font-medium cursor-pointer"
                      >
                        <Hash className="w-3.5 h-3.5 text-pink-400 shrink-0" />
                        <span>Directorio de #Hashtags</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setViewState((prev) => ({
                            ...prev,
                            isSelectionMode: !prev.isSelectionMode,
                            selectedMessageIds: prev.isSelectionMode ? [] : prev.selectedMessageIds,
                          }))
                        }
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors text-left font-medium cursor-pointer sm:hidden"
                      >
                        <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {viewState.isSelectionMode ? "Cancelar Selección" : "Seleccionar Mensajes"}
                        </span>
                      </button>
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
                    <button
                      type="button"
                      onClick={() => setViewState((prev) => ({ ...prev, selectedMessageIds: [] }))}
                      className="text-[11px] text-muted-foreground hover:text-foreground underline cursor-pointer"
                    >
                      Desmarcar
                    </button>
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
                  <button
                    type="button"
                    onClick={clearError}
                    className="p-0.5 hover:text-white"
                    title="Cerrar advertencia"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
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
                    <button
                      type="button"
                      onClick={handleCloseInChatSearch}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-400 transition-colors"
                      title="Cerrar búsqueda"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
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
                  <button
                    type="button"
                    onClick={handleUnpinMessage}
                    className="p-1 text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10 rounded transition-colors shrink-0 cursor-pointer"
                    title="Desfijar mensaje"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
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
                    const isOutgoingRead =
                      msg.is_read ||
                      (activeChat?.read_outbox_max_id
                        ? msg.id <= activeChat.read_outbox_max_id
                        : false);
                    const hasMedia = msg.media_type === "video" || msg.media_type === "photo";
                    const isDirectoryMessage = Boolean(
                      msg.text && (
                        msg.text.includes("ÍNDICE DE ETIQUETAS Y CONTENIDO") ||
                        msg.text.includes("ÍNDICE DE CONTENIDO") ||
                        (msg.text.startsWith("📌") && msg.text.includes("ÍNDICE"))
                      )
                    );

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

                        <div
                          id={`msg-${msg.id}`}
                          className={cn(
                            "flex items-center gap-2 max-w-full transition-all duration-500 rounded-2xl",
                            msg.is_outgoing ? "self-end justify-end" : "self-start justify-start",
                            viewState.highlightedMessageId === msg.id &&
                              "ring-2 ring-cyan-400 bg-cyan-500/15 p-1 -m-1 shadow-lg shadow-cyan-500/30 animate-pulse"
                          )}
                        >
                          {viewState.isSelectionMode && (
                            <button
                              type="button"
                              onClick={() => {
                                setViewState((prev) => {
                                  const exists = prev.selectedMessageIds.includes(msg.id);
                                  return {
                                    ...prev,
                                    selectedMessageIds: exists
                                      ? prev.selectedMessageIds.filter((id) => id !== msg.id)
                                      : [...prev.selectedMessageIds, msg.id],
                                  };
                                });
                              }}
                              className="p-1 rounded hover:bg-secondary text-muted-foreground transition-colors shrink-0"
                              title="Seleccionar mensaje"
                            >
                              {viewState.selectedMessageIds.includes(msg.id) ? (
                                <CheckSquare className="w-4 h-4 text-cyan-400" />
                              ) : (
                                <Square className="w-4 h-4 text-muted-foreground" />
                              )}
                            </button>
                          )}

                          {/* Telegram Official-Styled Bubble adapted to Dark Cyber */}
                          <div
                            onMouseDown={() => handleStartLongPress(msg)}
                            onMouseUp={handleCancelLongPress}
                            onMouseLeave={handleCancelLongPress}
                            onTouchStart={() => handleStartLongPress(msg)}
                            onTouchEnd={handleCancelLongPress}
                            className={cn(
                              "group relative flex flex-col shadow-md transition-all overflow-hidden select-text",
                              hasMedia
                                ? "w-[280px] sm:w-[340px] md:w-[380px] max-w-[92%] sm:max-w-[420px]"
                                : "max-w-[85%] sm:max-w-[75%] md:max-w-[65%] w-fit min-w-[140px]",
                              msg.is_outgoing
                                ? "bg-primary/20 dark:bg-[#1a3353] border border-primary/30 dark:border-[#2d527c] text-foreground dark:text-slate-100 rounded-[18px] rounded-br-[4px] self-end"
                                : "bg-card dark:bg-[#172338] border border-border dark:border-[#22354e] text-foreground dark:text-slate-100 rounded-[18px] rounded-bl-[4px] self-start"
                            )}
                          >
                            {/* Hover Action Buttons (Forward / Pin / Edit / Hash / Delete) */}
                            {!isEditingThis && (
                              <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 absolute top-2 right-2 z-20">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setViewState((prev) => ({
                                      ...prev,
                                      forwardModalOpen: true,
                                      forwardMessageIds: [msg.id],
                                    }))
                                  }
                                  title="Reenviar mensaje"
                                  className="p-1 rounded bg-black/60 hover:bg-black/80 text-white/80 hover:text-cyan-400 transition-colors border border-white/10 cursor-pointer shadow-xs"
                                >
                                  <Forward className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setViewState((prev) => ({
                                      ...prev,
                                      pinConfirmTargetMsg: msg,
                                    }))
                                  }
                                  title="Fijar mensaje en el chat"
                                  className="p-1 rounded bg-black/60 hover:bg-black/80 text-white/80 hover:text-cyan-400 transition-colors border border-white/10 cursor-pointer shadow-xs"
                                >
                                  <Pin className="w-3 h-3" />
                                </button>
                                {msg.is_outgoing && (
                                  <button
                                    type="button"
                                    onClick={() => handleStartEdit(msg)}
                                    title="Editar mensaje"
                                    className="p-1 rounded bg-black/60 hover:bg-black/80 text-white/80 hover:text-white transition-colors border border-white/10 cursor-pointer shadow-xs"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setViewState((prev) => ({
                                      ...prev,
                                      hashtagModalOpen: true,
                                      hashtagModalTargetMsgId: msg.id,
                                    }))
                                  }
                                  title={isDirectoryMessage ? "Re-escanear y actualizar este índice" : "Generar/actualizar índice en este mensaje"}
                                  className="p-1 rounded bg-black/60 hover:bg-black/80 text-pink-400 hover:text-pink-300 transition-colors border border-white/10 cursor-pointer shadow-xs"
                                >
                                  <Hash className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setViewState((prev) => ({
                                      ...prev,
                                      deleteMessageTargetId: msg.id,
                                    }));
                                  }}
                                  title="Eliminar mensaje"
                                  className="p-1 rounded bg-black/60 hover:bg-black/80 text-white/80 hover:text-rose-400 transition-colors border border-white/10 cursor-pointer shadow-xs"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}

                            {/* Media Preview Card (Video / Photo / Document) */}
                            {hasMedia && (
                              <div className="w-full overflow-hidden">
                                <ChatMediaThumbnail
                                  chatId={msg.chat_id}
                                  messageId={msg.id}
                                  mediaType={msg.media_type}
                                  accountId={selectedAccountId}
                                  text={msg.text}
                                  onOpenViewer={() => setViewState((prev) => ({ ...prev, previewModalMsg: msg }))}
                                />
                              </div>
                            )}

                            {/* Bubble Content Body */}
                            <div className="p-3 sm:p-3.5 space-y-1.5">
                              {/* Interactive Hashtag Directory Header Banner */}
                              {isDirectoryMessage && !isEditingThis && (
                                <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-pink-500/20 bg-pink-500/10 -mx-1 px-2.5 py-1.5 rounded-t-lg">
                                  <div className="flex items-center gap-1.5 text-pink-400 text-xs font-semibold">
                                    <Hash className="w-3.5 h-3.5 shrink-0" />
                                    <span>Directorio de Hashtags</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setViewState((prev) => ({
                                        ...prev,
                                        hashtagModalOpen: true,
                                        hashtagModalTargetMsgId: msg.id,
                                      }));
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-pink-600 hover:bg-pink-500 text-white transition-colors cursor-pointer shadow-xs border border-pink-400/30"
                                    title="Re-escanear canal y actualizar este mensaje"
                                  >
                                    <RefreshCw className="w-2.5 h-2.5" />
                                    <span>Re-escanear y editar</span>
                                  </button>
                                </div>
                              )}
                              {/* Sender Name (only on incoming messages in multi-user groups) */}
                              {Boolean(!msg.is_outgoing && activeChat?.type === "group" && msg.sender_name) && (
                                <div className="text-xs font-semibold text-primary font-mono truncate select-none leading-none mb-1">
                                  {msg.sender_name}
                                </div>
                              )}

                              {msg.media_type === "document" && (
                                <div className="flex items-center gap-1.5 px-2 py-1 mb-1 rounded bg-secondary/70 border border-border text-amber-500 dark:text-amber-300 text-[11px] font-mono w-fit">
                                  <FileText className="w-3.5 h-3.5 text-amber-500" />
                                  <span>Documento / Archivo</span>
                                </div>
                              )}

                              {/* Message content or inline editing with floating timestamp */}
                              {isEditingThis ? (
                                <div className="space-y-1.5 mt-0.5">
                                  <input
                                    type="text"
                                    value={viewState.editText}
                                    onChange={(e) =>
                                      setViewState((s) => ({ ...s, editText: e.target.value }))
                                    }
                                    className="w-full bg-secondary/70 border border-primary/50 rounded px-2.5 py-1.5 text-sm text-foreground focus:outline-none"
                                    autoFocus
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        handleSaveEdit(msg.id);
                                      } else if (e.key === "Escape") {
                                        setEditingMessage(null);
                                      }
                                    }}
                                  />
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setEditingMessage(null)}
                                      className="p-1 px-2 rounded text-xs text-muted-foreground hover:text-foreground bg-secondary hover:bg-secondary/80 flex items-center gap-1 border border-border cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                      Cancelar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSaveEdit(msg.id)}
                                      className="p-1 px-2 rounded text-xs text-primary-foreground bg-primary hover:bg-primary/90 font-semibold flex items-center gap-1 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" />
                                      Guardar
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="leading-relaxed break-words whitespace-pre-wrap font-sans text-[13.5px] sm:text-sm text-foreground dark:text-slate-100">
                                  {msg.text && (
                                    <span>
                                      {renderFormattedMessageText(
                                        msg.text,
                                        (url) => handleTelegramActionClick(url),
                                        handleMessagePermalinkClick,
                                        handleHashtagClick,
                                        msg.id
                                      )}
                                    </span>
                                  )}
                                  {/* Floating Telegram Timestamp & Checkmarks */}
                                  <span className="float-right ml-3 mt-1.5 -mb-0.5 inline-flex items-center gap-1 text-[11px] font-mono opacity-70 leading-none select-none">
                                    <span>{msg.date}</span>
                                    {msg.is_outgoing && !isEditingThis && (
                                      isOutgoingRead ? (
                                        <CheckCheck className="w-3.5 h-3.5 text-primary ml-0.5 shrink-0" />
                                      ) : (
                                        <Check className="w-3.5 h-3.5 text-muted-foreground ml-0.5 shrink-0" />
                                      )
                                    )}
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Bot Interactive Buttons (reply_markup) */}
                            {msg.buttons && msg.buttons.length > 0 && (
                              <div className="px-2.5 pb-2.5 space-y-1 w-full">
                                {msg.buttons.map((row, rowIdx) => (
                                  <div key={rowIdx} className="flex items-center gap-1.5 flex-wrap w-full">
                                    {row.map((btn, colIdx) => {
                                      if (btn.url) {
                                        const isTgLink =
                                          btn.url.includes("t.me/") ||
                                          btn.url.includes("telegram.me/") ||
                                          btn.url.startsWith("+");

                                        return (
                                          <button
                                            key={colIdx}
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              if (isTgLink) {
                                                handleTelegramActionClick(btn.url!);
                                              } else {
                                                window.open(btn.url!, "_blank", "noopener,noreferrer");
                                              }
                                            }}
                                            className="flex-1 min-w-[120px] text-center px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-secondary/90 hover:bg-secondary text-primary border border-border/80 hover:border-primary/40 transition-colors shadow-xs cursor-pointer"
                                            title={isTgLink ? "Abrir en Telegram Hub" : "Abrir enlace externo"}
                                          >
                                            {btn.text} {isTgLink ? "↗" : "🌐"}
                                          </button>
                                        );
                                      }
                                      return (
                                        <button
                                          key={colIdx}
                                          type="button"
                                          onClick={async () => {
                                            try {
                                              await chatApi.clickMessageButton(msg.chat_id, msg.id, {
                                                button_text: btn.text,
                                                row: btn.row ?? rowIdx,
                                                col: btn.col ?? colIdx,
                                                account_id: selectedAccountId || activeChat.account_id,
                                              });
                                              await refreshActiveMessages();
                                            } catch (err: any) {
                                              console.error("Bot button click error:", err);
                                            }
                                          }}
                                          className="flex-1 min-w-[120px] text-center px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-secondary/90 hover:bg-primary/20 text-foreground hover:text-primary border border-border/80 hover:border-primary/40 transition-colors shadow-xs cursor-pointer active:scale-95"
                                        >
                                          {btn.text}
                                        </button>
                                      );
                                    })}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                      </div>
                    </React.Fragment>
                    );
                  })
                )}
                <div ref={messagesEndRef} />

                {/* Floating Scroll-to-Bottom Button */}
                {isScrolledUp && (
                  <button
                    type="button"
                    onClick={() => {
                      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
                      if (activeChat && activeChat.unread_count > 0) {
                        markAsRead(activeChat.id);
                      }
                      setIsScrolledUp(false);
                    }}
                    className="sticky bottom-2 self-end mr-2 z-20 p-2 rounded-full bg-card border border-primary/40 text-primary shadow-2xl hover:bg-muted transition-all flex items-center gap-1.5 backdrop-blur-md group"
                    title="Ir a los mensajes más recientes"
                  >
                    <ChevronDown className="w-4 h-4 group-hover:translate-y-0.5 transition-transform" />
                    {activeChat.unread_count > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full text-[11px] font-mono font-bold bg-primary text-primary-foreground">
                        {activeChat.unread_count}
                      </span>
                    )}
                  </button>
                )}
              </div>

              {/* File Attachment Banner (shrink-0) */}
              {selectedFile && (
                <div className="p-2 px-3 bg-secondary/50 border-t border-border flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {filePreviewUrl ? (
                      selectedFile.type.startsWith("image/") ? (
                        <img
                          src={filePreviewUrl}
                          alt="Preview"
                          className="w-9 h-9 object-cover rounded border border-border shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
                          <FileVideo className="w-4 h-4 text-primary" />
                        </div>
                      )
                    ) : (
                      <div className="w-9 h-9 rounded bg-secondary border border-border flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4 text-muted-foreground" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">{selectedFile.name}</p>
                      <p className="text-[11px] text-muted-foreground font-mono">
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • {selectedFile.type || "Archivo local"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                    title="Quitar archivo adjunto"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Message Input Footer or Read-Only Notice (shrink-0) */}
              {activeChat.can_post === false ? (
                <div className="p-3 border-t border-border bg-secondary/40 flex items-center justify-center gap-2 text-muted-foreground text-xs shrink-0 font-medium">
                  <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Este canal o grupo es de solo lectura. No tenés permisos para publicar mensajes aquí.</span>
                </div>
              ) : (
                <form
                  onSubmit={handleSend}
                  className="p-2.5 border-t border-border bg-card flex items-center gap-2 shrink-0"
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setSelectedFile(file);
                      }
                      e.target.value = "";
                    }}
                    accept="video/*,image/*,.pdf,.doc,.docx,.zip,.tar,.gz,.txt"
                    className="hidden"
                  />
                  <Button aria-label="Adjuntar video, foto o archivo local"
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    className="h-8 px-2 text-muted-foreground hover:text-primary hover:bg-muted shrink-0"
                    title="Adjuntar video, foto o archivo local"
                  >
                    <Paperclip className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setViewState((prev) => ({ ...prev, isIngestionModalOpen: true }))
                    }
                    disabled={isUploading}
                    className="h-8 px-2 text-pink-400 hover:text-pink-300 hover:bg-pink-500/10 shrink-0 flex items-center gap-1 font-mono text-[11px] cursor-pointer"
                    title="Ingestar video desde TikTok, Instagram Reels o YouTube Shorts directo a este chat"
                  >
                    <DownloadCloud className="w-4 h-4" />
                    <span className="hidden sm:inline">TikTok/Reels</span>
                  </Button>
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={
                      selectedFile
                        ? "Añadir un comentario o caption al archivo..."
                        : "Escribí un mensaje..."
                    }
                    disabled={isUploading}
                    className="flex-1 bg-secondary/60 border border-border rounded-md px-3 py-1.5 h-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
                    aria-label="Mensaje a enviar"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isUploading || (!inputText.trim() && !selectedFile)}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold rounded-md px-2.5 sm:px-3.5 h-8 flex items-center gap-1.5 shrink-0 shadow-sm"
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span className="hidden sm:inline">Subiendo...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{selectedFile ? "Publicar" : "Enviar"}</span>
                      </>
                    )}
                  </Button>
                </form>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-zinc-500">
              <ShieldAlert className="w-8 h-8 mb-2 opacity-40 text-cyan-400" />
              <p className="text-xs">Seleccioná un chat de la lista para ver el historial.</p>
            </div>
          )}
        </section>
      </div>

      {/* Shadcn UI Dialog: Agregar a Canal o Grupo / Pase VIP */}
      <Dialog
        open={!!viewState.vipModal?.isOpen}
        onOpenChange={(open) => {
          if (!open) setViewState((s) => ({ ...s, vipModal: null }));
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md border-border bg-card max-h-[88dvh] overflow-y-auto p-3.5 sm:p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base text-foreground">
              <Key className="w-4 h-4 text-primary" />
              Agregar a Canal o Grupo / Pase VIP
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground pt-1">
              Asigná acceso a <strong>{activeChat?.title}</strong> en una de tus comunidades administradas.
            </DialogDescription>
          </DialogHeader>

          {/* User Preview Mini-Card */}
          {activeChat && (
            <div className="p-2.5 rounded border border-border bg-secondary/40 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs">
                  {(activeChat.title || "U").charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="font-semibold text-foreground text-xs leading-none">
                    {activeChat.title}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                    {activeChat.username ? `@${activeChat.username}` : `ID: ${activeChat.id}`}
                  </div>
                </div>
              </div>
              <Badge variant="outline" className="text-[11px] bg-background">
                Chat Activo
              </Badge>
            </div>
          )}

          <div className="space-y-3 py-1 text-xs">
            {/* Channel/Group selector */}
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground block">
                Canal o Grupo Destino (Comunidades Propias)
              </label>
              <Select
                value={String(viewState.vipModal?.channelId || "")}
                onValueChange={(val) =>
                  setViewState((s) => ({
                    ...s,
                    vipModal: s.vipModal ? { ...s.vipModal, channelId: Number(val) } : null,
                  }))
                }
              >
                <SelectTrigger className="w-full h-8 text-xs bg-background">
                  <SelectValue placeholder="Seleccionar canal o grupo" />
                </SelectTrigger>
                <SelectContent>
                  {viewState.channels.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.type === "supergroup" || c.type === "group" ? "[Grupo] " : "[Canal] "}
                      {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Duration selector */}
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground block">Duración del Acceso</label>
              <Select
                value={String(viewState.vipModal?.durationDays || 30)}
                onValueChange={(val) =>
                  setViewState((s) => ({
                    ...s,
                    vipModal: s.vipModal ? { ...s.vipModal, durationDays: Number(val) } : null,
                  }))
                }
              >
                <SelectTrigger className="w-full h-8 text-xs bg-background">
                  <SelectValue placeholder="Seleccionar duración" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 Día (Acceso 24h)</SelectItem>
                  <SelectItem value="3">3 Días (Fin de semana)</SelectItem>
                  <SelectItem value="7">7 Días (Acceso de Prueba)</SelectItem>
                  <SelectItem value="15">15 Días</SelectItem>
                  <SelectItem value="30">30 Días (Mensual)</SelectItem>
                  <SelectItem value="60">60 Días (Bimestral)</SelectItem>
                  <SelectItem value="90">90 Días (Trimestral)</SelectItem>
                  <SelectItem value="180">180 Días (Semestral)</SelectItem>
                  <SelectItem value="365">365 Días (Anual)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Entry Mode Toggle */}
            <div className="space-y-1.5 pt-1">
              <label className="font-semibold text-foreground block">Método de Asignación</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setViewState((s) => ({
                      ...s,
                      vipModal: s.vipModal ? { ...s.vipModal, directInvite: false } : null,
                    }))
                  }
                  className={cn(
                    "p-2 rounded border text-left transition-colors flex flex-col gap-0.5",
                    !viewState.vipModal?.directInvite
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-card/60 text-muted-foreground hover:border-muted-foreground/40"
                  )}
                >
                  <span className="font-semibold text-[11px] flex items-center gap-1">
                    <Key className="w-3 h-3 text-primary" /> Pase VIP (Recomendado)
                  </span>
                  <span className="text-[11px] text-muted-foreground leading-tight">
                    Enlace efímero con aprobación y temporizador
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setViewState((s) => ({
                      ...s,
                      vipModal: s.vipModal ? { ...s.vipModal, directInvite: true } : null,
                    }))
                  }
                  className={cn(
                    "p-2 rounded border text-left transition-colors flex flex-col gap-0.5",
                    viewState.vipModal?.directInvite
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-card/60 text-muted-foreground hover:border-muted-foreground/40"
                  )}
                >
                  <span className="font-semibold text-[11px] flex items-center gap-1">
                    <UserPlus className="w-3 h-3 text-cyan-400" /> Ingreso Directo
                  </span>
                  <span className="text-[11px] text-muted-foreground leading-tight">
                    Agrega al usuario inmediatamente vía MTProto
                  </span>
                </button>
              </div>
            </div>

            {/* Feedback message */}
            {viewState.vipModal?.feedback && (
              <div
                className={cn(
                  "p-2.5 rounded text-xs border flex items-center gap-2",
                  viewState.vipModal.feedback.type === "success"
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                    : "bg-destructive/10 border-destructive/30 text-destructive"
                )}
              >
                {viewState.vipModal.feedback.type === "success" ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                )}
                <span>{viewState.vipModal.feedback.message}</span>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-border">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewState((s) => ({ ...s, vipModal: null }))}
              disabled={viewState.isSubmitting}
              className="h-8 text-xs"
            >
              Cerrar
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleConfirmVipModal}
              disabled={viewState.isSubmitting || !viewState.vipModal?.channelId}
              className="h-8 text-xs gap-1.5 font-semibold"
            >
              {viewState.isSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              {!viewState.vipModal?.directInvite ? "Generar y Enviar Enlace" : "Agregar Directamente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* User VIP Memberships Dialog */}
      <Dialog
        open={viewState.showUserVipPopover}
        onOpenChange={(open) => setViewState((s) => ({ ...s, showUserVipPopover: open }))}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md border-border bg-card max-h-[88dvh] overflow-y-auto p-3.5 sm:p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base text-foreground">
              <Key className="w-4 h-4 text-cyan-400" />
              <span>Canales VIP de {activeChat?.title || "Usuario"}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Canales y grupos a los que este usuario tiene pase o invitación VIP asociada.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2 max-h-64 overflow-y-auto">
            {viewState.userMemberships.map((m) => {
              const ch = viewState.channels.find((c) => c.id === m.channel_id);
              return (
                <div
                  key={m.id}
                  className="p-2.5 rounded-md border border-border bg-secondary/30 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">
                      {ch?.title || `Canal ${m.channel_id}`}
                    </span>
                    {m.status === "ACTIVE" ? (
                      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 text-[11px]">
                        Activo
                      </Badge>
                    ) : m.status === "INVITED" ? (
                      <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 text-[11px]">
                        Invitación Enviada
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-amber-500/10 text-amber-400 border-amber-500/30 text-[11px]">
                        {m.status}
                      </Badge>
                    )}
                  </div>
                  {m.invite_link && (
                    <div className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                      <span className="truncate flex-1 select-all">{m.invite_link}</span>
                    </div>
                  )}
                  <div className="text-[11px] text-muted-foreground font-mono flex justify-between">
                    <span>Vence: {new Date(m.expires_at).toLocaleDateString()}</span>
                    {m.joined_at && <span>Unido: {new Date(m.joined_at).toLocaleDateString()}</span>}
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewState((s) => ({ ...s, showUserVipPopover: false }))}
              className="text-xs"
            >
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Message Confirmation Dialog (Replaces browser window.confirm alert) */}
      <Dialog
        open={viewState.deleteMessageTargetId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setViewState((prev) => ({ ...prev, deleteMessageTargetId: null }));
          }
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md bg-card border-border shadow-2xl p-4 sm:p-6">
          <DialogHeader className="space-y-2">
            <div className="w-10 h-10 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500">
              <Trash2 className="w-5 h-5" />
            </div>
            <DialogTitle className="text-base font-semibold text-foreground">
              ¿Eliminar mensaje de Telegram?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
              Esta acción eliminará el mensaje permanentemente de la conversación o canal de Telegram tanto para vos como para todos los participantes. Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="flex flex-row items-center justify-end gap-2 pt-2 border-t border-border mt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewState((prev) => ({ ...prev, deleteMessageTargetId: null }))}
              className="h-8 text-xs px-3"
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={async () => {
                const targetId = viewState.deleteMessageTargetId;
                setViewState((prev) => ({ ...prev, deleteMessageTargetId: null }));
                if (targetId !== null) {
                  await deleteMessage(targetId);
                }
              }}
              className="h-8 text-xs px-4 gap-1.5 font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Eliminar mensaje</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

      {/* Immersive Cinema Fullscreen Media Viewer */}
      {viewState.previewModalMsg && activeChat &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-md flex flex-col justify-between overflow-hidden select-none animate-in fade-in duration-200"
            onClick={() => setViewState((prev) => ({ ...prev, previewModalMsg: null }))}
          >
            {/* Top Floating Glass Header Bar */}
            <div
              className="relative z-50 flex items-center justify-between px-3 sm:px-4 py-2 sm:py-3 bg-gradient-to-b from-black/95 via-black/80 to-transparent backdrop-blur-sm border-b border-white/10 shrink-0 gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                <span className="text-xs sm:text-sm font-bold text-white font-mono tracking-wide truncate">
                  <span className="hidden sm:inline">Mensaje </span>#{viewState.previewModalMsg.id}
                </span>
                <span className="px-1.5 sm:px-2 py-0.5 rounded text-[11px] sm:text-[11px] font-mono uppercase bg-primary/20 text-primary border border-primary/30 font-semibold whitespace-nowrap shrink-0">
                  {viewState.previewModalMsg.media_type || "Media"}
                </span>
                {previewIndex >= 0 && (
                  <span className="text-[11px] sm:text-xs font-mono text-zinc-300 bg-white/10 px-2 sm:px-2.5 py-0.5 rounded-full border border-white/15 whitespace-nowrap shrink-0">
                    {previewIndex + 1} / {previewableMessages.length}
                  </span>
                )}
              </div>

              {/* Top Right Quick Actions */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {/* Select / Deselect Button (only if own/admin) */}
                {Boolean(activeChat.is_creator || activeChat.is_admin) && (
                  <Button
                    variant={
                      viewState.selectedMessageIds.includes(viewState.previewModalMsg.id)
                        ? "destructive"
                        : "default"
                    }
                    size="sm"
                    onClick={() => {
                      if (!viewState.previewModalMsg) return;
                      const msgId = viewState.previewModalMsg.id;
                      setViewState((prev) => {
                        const exists = prev.selectedMessageIds.includes(msgId);
                        return {
                          ...prev,
                          isSelectionMode: true,
                          selectedMessageIds: exists
                            ? prev.selectedMessageIds.filter((id) => id !== msgId)
                            : [...prev.selectedMessageIds, msgId],
                        };
                      });
                    }}
                    className="h-7 sm:h-8 text-[11px] sm:text-xs px-2.5 sm:px-3.5 font-mono gap-1.5 shadow-lg backdrop-blur-sm cursor-pointer"
                  >
                    {viewState.selectedMessageIds.includes(viewState.previewModalMsg.id) ? (
                      <>
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>Desmarcar</span>
                      </>
                    ) : (
                      <>
                        <Square className="w-3.5 h-3.5" />
                        <span>Seleccionar</span>
                      </>
                    )}
                  </Button>
                )}

                <div className="w-[1px] h-5 bg-white/20 mx-0.5 sm:mx-1 hidden sm:block" />

                {/* Close Button */}
                <Button aria-label="Cerrar visor (Esc)"
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setViewState((prev) => ({ ...prev, previewModalMsg: null }))}
                  className="h-7 w-7 sm:h-8 sm:w-8 rounded-full bg-white/10 hover:bg-white/25 text-zinc-300 hover:text-white transition-all border border-white/10 cursor-pointer p-0"
                  title="Cerrar visor (Esc)"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" />
                </Button>
              </div>
            </div>

            {/* Central Full-Screen Media Stage with Floating Navigation Chevrons */}
            <div
              className="relative flex-1 min-h-0 w-full flex items-center justify-center p-1 sm:p-6 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Left Floating Chevron */}
              {hasPrevPreview && (
                <Button aria-label="Elemento anterior (Flecha Izquierda ←)"
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handlePrevPreview}
                  className="absolute left-1.5 sm:left-6 z-40 h-8 w-8 sm:h-12 sm:w-12 rounded-full bg-black/50 hover:bg-black/90 text-white/80 hover:text-white border border-white/20 hover:border-primary/60 transition-all hover:scale-105 shadow-2xl backdrop-blur-md cursor-pointer p-0"
                  title="Elemento anterior (Flecha Izquierda ←)"
                >
                  <ChevronLeft className="w-4 h-4 sm:w-7 sm:h-7" />
                </Button>
              )}

              {/* Right Floating Chevron */}
              {hasNextPreview && (
                <Button aria-label="Siguiente elemento (Flecha Derecha →)"
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handleNextPreview}
                  className="absolute right-1.5 sm:right-6 z-40 h-8 w-8 sm:h-12 sm:w-12 rounded-full bg-black/50 hover:bg-black/90 text-white/80 hover:text-white border border-white/20 hover:border-primary/60 transition-all hover:scale-105 shadow-2xl backdrop-blur-md cursor-pointer p-0"
                  title="Siguiente elemento (Flecha Derecha →)"
                >
                  <ChevronRight className="w-4 h-4 sm:w-7 sm:h-7" />
                </Button>
              )}

              {/* Center Media: fits safely within viewport constraints without pushing header or footer */}
              <div className="relative max-w-full max-h-full flex items-center justify-center">
                {viewState.previewModalMsg.media_type === "video" ? (
                  <video
                    key={viewState.previewModalMsg.id}
                    src={`/api/dialogs/${activeChat.id}/messages/${viewState.previewModalMsg.id}/video${
                      selectedAccountId ? `?account_id=${selectedAccountId}` : ""
                    }`}
                    poster={`/api/dialogs/${activeChat.id}/messages/${viewState.previewModalMsg.id}/thumbnail${
                      selectedAccountId ? `?account_id=${selectedAccountId}` : ""
                    }`}
                    controls
                    autoPlay
                    playsInline
                    className="max-h-[calc(100dvh-10.5rem)] sm:max-h-[80vh] w-auto max-w-[calc(100vw-1rem)] sm:max-w-[94vw] object-contain rounded-lg shadow-2xl"
                  />
                ) : (
                  <img
                    key={viewState.previewModalMsg.id}
                    src={`/api/dialogs/${activeChat.id}/messages/${viewState.previewModalMsg.id}/thumbnail${
                      selectedAccountId ? `?account_id=${selectedAccountId}` : ""
                    }`}
                    alt="Vista previa de imagen"
                    className="max-h-[calc(100dvh-10.5rem)] sm:max-h-[80vh] w-auto max-w-[calc(100vw-1rem)] sm:max-w-[94vw] object-contain rounded-lg shadow-2xl"
                  />
                )}
              </div>
            </div>

            {/* Bottom Floating Glass Footer Bar (Caption, Metadata & Shortcuts) */}
            <div
              className="relative z-50 px-3 sm:px-4 py-2 sm:py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/95 via-black/85 to-transparent backdrop-blur-md border-t border-white/10 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="max-w-4xl mx-auto flex flex-col gap-1.5 sm:gap-2">
                {/* Metadata Row: Date & Shortcuts */}
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  {viewState.previewModalMsg.date ? (
                    <span className="text-zinc-400 font-mono text-[11px] sm:text-[11px]">
                      {viewState.previewModalMsg.date}
                    </span>
                  ) : (
                    <span className="text-[11px] text-zinc-500 italic font-mono">
                      Multimedia sin texto
                    </span>
                  )}
                  <span className="hidden sm:inline-block text-[11px] text-zinc-500 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                    ← → Navegar | Esc Salir
                  </span>
                </div>

                {/* Caption / Description */}
                {viewState.previewModalMsg.text && (
                  <div className="min-w-0">
                    <p className="text-xs text-zinc-200 line-clamp-2 hover:line-clamp-none transition-all cursor-pointer font-sans leading-relaxed bg-white/5 border border-white/10 px-2.5 py-1.5 rounded-lg max-h-20 sm:max-h-24 overflow-y-auto break-words whitespace-pre-wrap">
                      {viewState.previewModalMsg.text}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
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