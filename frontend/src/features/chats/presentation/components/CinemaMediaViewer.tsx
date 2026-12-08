import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { CheckSquare, ChevronLeft, ChevronRight, Square, X } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import type { Chat, Message } from "../../domain/types";

export interface CinemaMediaViewerProps {
  msg: Message;
  chat: Chat;
  accountId: number | null;
  index: number;
  total: number;
  hasPrev: boolean;
  hasNext: boolean;
  isSelected: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onToggleSelect: (messageId: number) => void;
}

export const CinemaMediaViewer: React.FC<CinemaMediaViewerProps> = ({
  msg,
  chat,
  accountId,
  index,
  total,
  hasPrev,
  hasNext,
  isSelected,
  onPrev,
  onNext,
  onClose,
  onToggleSelect,
}) => {
  // Keyboard navigation (ArrowLeft, ArrowRight, Escape)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowLeft" && hasPrev) {
        onPrev();
      } else if (e.key === "ArrowRight" && hasNext) {
        onNext();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasPrev, hasNext, onPrev, onNext, onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-md flex flex-col justify-between overflow-hidden select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      {/* Top Floating Glass Header Bar */}
      <div
        className="relative z-50 flex items-center justify-between px-3 sm:px-4 py-2 sm:py-3 bg-gradient-to-b from-black/95 via-black/80 to-transparent backdrop-blur-sm border-b border-white/10 shrink-0 gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <span className="text-xs sm:text-sm font-bold text-white font-mono tracking-wide truncate">
            <span className="hidden sm:inline">Mensaje </span>#{msg.id}
          </span>
          <span className="px-1.5 sm:px-2 py-0.5 rounded text-[11px] sm:text-[11px] font-mono uppercase bg-primary/20 text-primary border border-primary/30 font-semibold whitespace-nowrap shrink-0">
            {msg.media_type || "Media"}
          </span>
          {index >= 0 && (
            <span className="text-[11px] sm:text-xs font-mono text-zinc-300 bg-white/10 px-2 sm:px-2.5 py-0.5 rounded-full border border-white/15 whitespace-nowrap shrink-0">
              {index + 1} / {total}
            </span>
          )}
        </div>

        {/* Top Right Quick Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Select / Deselect Button (only if own/admin) */}
          {Boolean(chat.is_creator || chat.is_admin) && (
            <Button
              variant={
                isSelected
                  ? "destructive"
                  : "default"
              }
              size="sm"
              onClick={() => onToggleSelect(msg.id)}
              className="h-7 sm:h-8 text-[11px] sm:text-xs px-2.5 sm:px-3.5 font-mono gap-1.5 shadow-lg backdrop-blur-sm cursor-pointer"
            >
              {isSelected ? (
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
            onClick={onClose}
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
        {hasPrev && (
          <Button aria-label="Elemento anterior (Flecha Izquierda ←)"
            type="button"
            variant="ghost"
            size="icon"
            onClick={onPrev}
            className="absolute left-1.5 sm:left-6 z-40 h-8 w-8 sm:h-12 sm:w-12 rounded-full bg-black/50 hover:bg-black/90 text-white/80 hover:text-white border border-white/20 hover:border-primary/60 transition-all hover:scale-105 shadow-2xl backdrop-blur-md cursor-pointer p-0"
            title="Elemento anterior (Flecha Izquierda ←)"
          >
            <ChevronLeft className="w-4 h-4 sm:w-7 sm:h-7" />
          </Button>
        )}

        {/* Right Floating Chevron */}
        {hasNext && (
          <Button aria-label="Siguiente elemento (Flecha Derecha →)"
            type="button"
            variant="ghost"
            size="icon"
            onClick={onNext}
            className="absolute right-1.5 sm:right-6 z-40 h-8 w-8 sm:h-12 sm:w-12 rounded-full bg-black/50 hover:bg-black/90 text-white/80 hover:text-white border border-white/20 hover:border-primary/60 transition-all hover:scale-105 shadow-2xl backdrop-blur-md cursor-pointer p-0"
            title="Siguiente elemento (Flecha Derecha →)"
          >
            <ChevronRight className="w-4 h-4 sm:w-7 sm:h-7" />
          </Button>
        )}

        {/* Center Media: fits safely within viewport constraints without pushing header or footer */}
        <div className="relative max-w-full max-h-full flex items-center justify-center">
          {msg.media_type === "video" ? (
            <video
              key={msg.id}
              src={`/api/dialogs/${chat.id}/messages/${msg.id}/video${
                accountId ? `?account_id=${accountId}` : ""
              }`}
              poster={`/api/dialogs/${chat.id}/messages/${msg.id}/thumbnail${
                accountId ? `?account_id=${accountId}` : ""
              }`}
              controls
              autoPlay
              playsInline
              className="max-h-[calc(100dvh-10.5rem)] sm:max-h-[80vh] w-auto max-w-[calc(100vw-1rem)] sm:max-w-[94vw] object-contain rounded-lg shadow-2xl"
            />
          ) : (
            <img
              key={msg.id}
              src={`/api/dialogs/${chat.id}/messages/${msg.id}/thumbnail${
                accountId ? `?account_id=${accountId}` : ""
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
            {msg.date ? (
              <span className="text-zinc-400 font-mono text-[11px] sm:text-[11px]">
                {msg.date}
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
          {msg.text && (
            <div className="min-w-0">
              <p className="text-xs text-zinc-200 line-clamp-2 hover:line-clamp-none transition-all cursor-pointer font-sans leading-relaxed bg-white/5 border border-white/10 px-2.5 py-1.5 rounded-lg max-h-20 sm:max-h-24 overflow-y-auto break-words whitespace-pre-wrap">
                {msg.text}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
