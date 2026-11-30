import React from "react";
import {
  Check,
  CheckCheck,
  CheckSquare,
  FileText,
  Forward,
  Hash,
  Pencil,
  Pin,
  RefreshCw,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { cn } from "@/shared/lib/utils";
import type { Chat, Message } from "../../domain/types";
import { ChatMediaThumbnail } from "./ChatMediaThumbnail";
import { renderFormattedMessageText } from "./renderFormattedMessageText";

type BotButton = NonNullable<Message["buttons"]>[number][number];

export interface MessageBubbleProps {
  msg: Message;
  chatType: Chat["type"] | undefined;
  readOutboxMaxId: number | undefined;
  accountId: number | null;
  isHighlighted: boolean;
  isSelectionMode: boolean;
  isSelected: boolean;
  isEditing: boolean;
  editText: string;
  onToggleSelect: (id: number) => void;
  onLongPressStart: (msg: Message) => void;
  onLongPressCancel: () => void;
  onForward: (id: number) => void;
  onPin: (msg: Message) => void;
  onStartEdit: (msg: Message) => void;
  onOpenHashtagIndex: (id: number) => void;
  onDelete: (id: number) => void;
  onOpenPreview: (msg: Message) => void;
  onEditTextChange: (value: string) => void;
  onSaveEdit: (id: number) => void;
  onCancelEdit: () => void;
  onTelegramAction: (url: string) => void;
  onMessagePermalink: (url: string) => void;
  onHashtagClick: (tag: string, sourceMessageId?: number) => void;
  onBotButtonClick: (msg: Message, btn: BotButton, rowIdx: number, colIdx: number) => void;
}

const HOVER_ACTION =
  "h-auto w-auto p-1 rounded bg-black/60 hover:bg-black/80 transition-colors border border-white/10 shadow-xs";

const HoverAction: React.FC<{
  label: string;
  onClick: () => void;
  className: string;
  children: React.ReactNode;
}> = ({ label, onClick, className, children }) => (
  <Button
    type="button"
    variant="ghost"
    size="icon"
    onClick={onClick}
    title={label}
    aria-label={label}
    className={cn(HOVER_ACTION, className)}
  >
    {children}
  </Button>
);

const BOT_BUTTON =
  "h-auto flex-1 min-w-[120px] justify-center whitespace-normal px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-secondary/90 border border-border/80 hover:border-primary/40 transition-colors shadow-xs";

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  msg,
  chatType,
  readOutboxMaxId,
  accountId,
  isHighlighted,
  isSelectionMode,
  isSelected,
  isEditing,
  editText,
  onToggleSelect,
  onLongPressStart,
  onLongPressCancel,
  onForward,
  onPin,
  onStartEdit,
  onOpenHashtagIndex,
  onDelete,
  onOpenPreview,
  onEditTextChange,
  onSaveEdit,
  onCancelEdit,
  onTelegramAction,
  onMessagePermalink,
  onHashtagClick,
  onBotButtonClick,
}) => {
  const isOutgoingRead = msg.is_read || (readOutboxMaxId ? msg.id <= readOutboxMaxId : false);
  const hasMedia = msg.media_type === "video" || msg.media_type === "photo";
  const isDirectoryMessage = Boolean(
    msg.text &&
      (msg.text.includes("ÍNDICE DE ETIQUETAS Y CONTENIDO") ||
        msg.text.includes("ÍNDICE DE CONTENIDO") ||
        (msg.text.startsWith("📌") && msg.text.includes("ÍNDICE")))
  );

  return (
    <div
      id={`msg-${msg.id}`}
      className={cn(
        "flex items-center gap-2 max-w-full transition-all duration-500 rounded-2xl",
        msg.is_outgoing ? "self-end justify-end" : "self-start justify-start",
        isHighlighted && "ring-2 ring-cyan-400 bg-cyan-500/15 p-1 -m-1 shadow-lg shadow-cyan-500/30 animate-pulse"
      )}
    >
      {isSelectionMode && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-pressed={isSelected}
          onClick={() => onToggleSelect(msg.id)}
          className="h-auto w-auto p-1 rounded hover:bg-secondary text-muted-foreground shrink-0"
          title="Seleccionar mensaje"
          aria-label="Seleccionar mensaje"
        >
          {isSelected ? (
            <CheckSquare className="w-4 h-4 text-cyan-400" />
          ) : (
            <Square className="w-4 h-4 text-muted-foreground" />
          )}
        </Button>
      )}

      {/* Telegram Official-Styled Bubble adapted to Dark Cyber */}
      <div
        onMouseDown={() => onLongPressStart(msg)}
        onMouseUp={onLongPressCancel}
        onMouseLeave={onLongPressCancel}
        onTouchStart={() => onLongPressStart(msg)}
        onTouchEnd={onLongPressCancel}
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
        {!isEditing && (
          <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 absolute top-2 right-2 z-20">
            <HoverAction
              label="Reenviar mensaje"
              onClick={() => onForward(msg.id)}
              className="text-white/80 hover:text-cyan-400"
            >
              <Forward className="w-3 h-3" aria-hidden="true" />
            </HoverAction>
            <HoverAction
              label="Fijar mensaje en el chat"
              onClick={() => onPin(msg)}
              className="text-white/80 hover:text-cyan-400"
            >
              <Pin className="w-3 h-3" aria-hidden="true" />
            </HoverAction>
            {msg.is_outgoing && (
              <HoverAction
                label="Editar mensaje"
                onClick={() => onStartEdit(msg)}
                className="text-white/80 hover:text-white"
              >
                <Pencil className="w-3 h-3" aria-hidden="true" />
              </HoverAction>
            )}
            <HoverAction
              label={
                isDirectoryMessage
                  ? "Re-escanear y actualizar este índice"
                  : "Generar/actualizar índice en este mensaje"
              }
              onClick={() => onOpenHashtagIndex(msg.id)}
              className="text-pink-400 hover:text-pink-300"
            >
              <Hash className="w-3 h-3" aria-hidden="true" />
            </HoverAction>
            <HoverAction
              label="Eliminar mensaje"
              onClick={() => onDelete(msg.id)}
              className="text-white/80 hover:text-rose-400"
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
            </HoverAction>
          </div>
        )}

        {/* Media Preview Card (Video / Photo / Document) */}
        {hasMedia && (
          <div className="w-full overflow-hidden">
            <ChatMediaThumbnail
              chatId={msg.chat_id}
              messageId={msg.id}
              mediaType={msg.media_type}
              accountId={accountId}
              text={msg.text}
              onOpenViewer={() => onOpenPreview(msg)}
            />
          </div>
        )}

        {/* Bubble Content Body */}
        <div className="p-3 sm:p-3.5 space-y-1.5">
          {/* Interactive Hashtag Directory Header Banner */}
          {isDirectoryMessage && !isEditing && (
            <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-pink-500/20 bg-pink-500/10 -mx-1 px-2.5 py-1.5 rounded-t-lg">
              <div className="flex items-center gap-1.5 text-pink-400 text-xs font-semibold">
                <Hash className="w-3.5 h-3.5 shrink-0" />
                <span>Directorio de Hashtags</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenHashtagIndex(msg.id);
                }}
                className="h-auto gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-pink-600 hover:bg-pink-500 text-white shadow-xs border border-pink-400/30"
                title="Re-escanear canal y actualizar este mensaje"
              >
                <RefreshCw className="w-2.5 h-2.5" />
                <span>Re-escanear y editar</span>
              </Button>
            </div>
          )}

          {/* Sender Name (only on incoming messages in multi-user groups) */}
          {Boolean(!msg.is_outgoing && chatType === "group" && msg.sender_name) && (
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
          {isEditing ? (
            <div className="space-y-1.5 mt-0.5">
              <Input
                type="text"
                value={editText}
                onChange={(e) => onEditTextChange(e.target.value)}
                className="bg-secondary/70 border-primary/50 rounded px-2.5 py-1.5 h-auto text-sm"
                aria-label="Editar mensaje"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    onSaveEdit(msg.id);
                  } else if (e.key === "Escape") {
                    onCancelEdit();
                  }
                }}
              />
              <div className="flex items-center justify-end gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onCancelEdit}
                  className="h-auto p-1 px-2 gap-1 text-muted-foreground hover:text-foreground border border-border"
                >
                  <X className="w-3 h-3" />
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onSaveEdit(msg.id)}
                  className="h-auto p-1 px-2 gap-1"
                >
                  <Check className="w-3 h-3" />
                  Guardar
                </Button>
              </div>
            </div>
          ) : (
            <div className="leading-relaxed break-words whitespace-pre-wrap font-sans text-[13.5px] sm:text-sm text-foreground dark:text-slate-100">
              {msg.text && (
                <span>
                  {renderFormattedMessageText(
                    msg.text,
                    onTelegramAction,
                    onMessagePermalink,
                    onHashtagClick,
                    msg.id
                  )}
                </span>
              )}
              {/* Floating Telegram Timestamp & Checkmarks */}
              <span className="float-right ml-3 mt-1.5 -mb-0.5 inline-flex items-center gap-1 text-[11px] font-mono opacity-70 leading-none select-none">
                <span>{msg.date}</span>
                {msg.is_outgoing &&
                  (isOutgoingRead ? (
                    <CheckCheck className="w-3.5 h-3.5 text-primary ml-0.5 shrink-0" />
                  ) : (
                    <Check className="w-3.5 h-3.5 text-muted-foreground ml-0.5 shrink-0" />
                  ))}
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
                    const url = btn.url;
                    const isTgLink =
                      url.includes("t.me/") || url.includes("telegram.me/") || url.startsWith("+");
                    return (
                      <Button
                        key={colIdx}
                        type="button"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isTgLink) {
                            onTelegramAction(url);
                          } else {
                            window.open(url, "_blank", "noopener,noreferrer");
                          }
                        }}
                        className={cn(BOT_BUTTON, "text-primary hover:bg-secondary")}
                        title={isTgLink ? "Abrir en Telegram Hub" : "Abrir enlace externo"}
                      >
                        {btn.text} {isTgLink ? "↗" : "🌐"}
                      </Button>
                    );
                  }
                  return (
                    <Button
                      key={colIdx}
                      type="button"
                      variant="ghost"
                      onClick={() => onBotButtonClick(msg, btn, rowIdx, colIdx)}
                      className={cn(
                        BOT_BUTTON,
                        "text-foreground hover:bg-primary/20 hover:text-primary active:scale-95"
                      )}
                    >
                      {btn.text}
                    </Button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
