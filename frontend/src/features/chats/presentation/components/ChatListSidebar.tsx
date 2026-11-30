import React from "react";
import { Search, Users, Radio, User as UserIcon, Loader2, RefreshCw, Crown } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { ChatAvatar } from "@/shared/components/ui/chat-avatar";
import { ChatListSkeleton } from "@/shared/components/ui/skeleton";
import { cn } from "@/shared/lib/utils";
import type { Chat } from "../../domain/types";

type CategoryFilter = "all" | "channel" | "group" | "user";

interface ChatListSidebarProps {
  chats: Chat[];
  filteredChats: Chat[];
  activeChatId: number | null;
  accountId: number | null;
  searchFilter: string;
  categoryFilter: CategoryFilter;
  isLoadingDialogs: boolean;
  hasMoreDialogs: boolean;
  isLoadingMoreDialogs: boolean;
  isChatOpen: boolean;
  onSearchChange: (value: string) => void;
  onCategoryChange: (category: CategoryFilter) => void;
  onSelectChat: (id: number) => void;
  onLoadMore: () => void;
  onReload: () => void;
}

const getChatIcon = (type: Chat["type"]) => {
  switch (type) {
    case "group":
      return <Users className="w-3.5 h-3.5" />;
    case "channel":
      return <Radio className="w-3.5 h-3.5" />;
    default:
      return <UserIcon className="w-3.5 h-3.5" />;
  }
};

const CATEGORY_PILL = "h-auto px-2 py-0.5 rounded font-medium shrink-0 gap-1";
const pillState = (active: boolean) =>
  active
    ? "bg-primary text-primary-foreground font-semibold shadow-sm hover:bg-primary"
    : "text-muted-foreground hover:text-foreground bg-secondary/60 hover:bg-secondary/60";

export const ChatListSidebar: React.FC<ChatListSidebarProps> = ({
  chats,
  filteredChats,
  activeChatId,
  accountId,
  searchFilter,
  categoryFilter,
  isLoadingDialogs,
  hasMoreDialogs,
  isLoadingMoreDialogs,
  isChatOpen,
  onSearchChange,
  onCategoryChange,
  onSelectChat,
  onLoadMore,
  onReload,
}) => {
  const channelCount = chats.filter((c) => c.type === "channel").length;
  const groupCount = chats.filter((c) => c.type === "group").length;
  const userCount = chats.filter((c) => c.type === "user").length;

  const pills: { id: CategoryFilter; label: string; count: number; icon?: React.ReactNode }[] = [
    { id: "all", label: "Todos", count: chats.length },
    { id: "channel", label: "Canales", count: channelCount, icon: <Radio className="w-3 h-3" /> },
    { id: "group", label: "Grupos", count: groupCount, icon: <Users className="w-3 h-3" /> },
    { id: "user", label: "Directos", count: userCount, icon: <UserIcon className="w-3 h-3" /> },
  ];

  return (
    <aside
      className={cn(
        "md:col-span-5 lg:col-span-4 xl:col-span-3 border-r border-border flex flex-col bg-card h-full min-h-0 overflow-hidden",
        isChatOpen ? "hidden md:flex" : "flex"
      )}
    >
      {/* Search Bar (shrink-0) */}
      <div className="p-2.5 border-b border-border shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            value={searchFilter}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar chats o canales..."
            className="bg-secondary/60 rounded-md pl-8 pr-2.5 py-1.5 h-8"
            aria-label="Buscar chats"
          />
        </div>
      </div>

      {/* Category Filter Pills (shrink-0) */}
      <div className="flex items-center gap-1 p-2 px-2.5 border-b border-border shrink-0 bg-secondary/30 overflow-x-auto text-[11px] no-scrollbar">
        {pills.map((pill) => (
          <Button
            key={pill.id}
            type="button"
            variant="ghost"
            aria-pressed={categoryFilter === pill.id}
            onClick={() => onCategoryChange(pill.id)}
            className={cn(CATEGORY_PILL, pillState(categoryFilter === pill.id))}
          >
            {pill.icon}
            {pill.label} ({pill.count})
          </Button>
        ))}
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
              const isActive = chat.id === activeChatId;
              return (
                <Button
                  key={chat.id}
                  type="button"
                  variant="ghost"
                  aria-current={isActive ? "true" : undefined}
                  onClick={() => onSelectChat(chat.id)}
                  className={cn(
                    "h-auto w-full whitespace-normal justify-start items-start text-left rounded-none p-2.5 px-3 flex gap-2.5 hover:bg-muted/50 font-normal",
                    isActive && "bg-primary/10 border-l-2 border-primary"
                  )}
                >
                  <ChatAvatar
                    id={chat.id}
                    title={chat.title}
                    avatarColor={chat.avatar_color}
                    accountId={accountId || chat.account_id}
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
                </Button>
              );
            })}

            {/* Load More Button inside scroll container */}
            {hasMoreDialogs && (
              <div className="p-2.5 text-center bg-secondary/30 border-t border-border">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onLoadMore}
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
        <Button
          type="button"
          variant="ghost"
          onClick={onReload}
          className="h-auto p-0 text-[11px] font-mono hover:text-primary hover:bg-transparent gap-1"
        >
          <RefreshCw className={cn("w-3 h-3", isLoadingDialogs && "animate-spin text-primary")} />
          Recargar
        </Button>
      </div>
    </aside>
  );
};
