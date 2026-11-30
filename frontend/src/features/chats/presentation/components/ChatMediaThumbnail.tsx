import React, { useState } from "react";
import {
  Loader2,
  X,
  FileVideo,
  Image as ImageIcon,
  Play,
  Maximize2,
} from "lucide-react";
import { createPortal } from "react-dom";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/lib/utils";

interface ChatMediaThumbnailProps {
  chatId: number;
  messageId: number;
  mediaType: "video" | "photo" | "document" | "text" | undefined;
  accountId?: number | null;
  text?: string;
  onOpenViewer?: () => void;
}

export const ChatMediaThumbnail: React.FC<ChatMediaThumbnailProps> = ({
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
          <Button variant="ghost"
            type="button"
            onClick={() => (onOpenViewer ? onOpenViewer() : setShowModal(true))}
            title="Ampliar video (Pantalla completa / visor de cine)"
            aria-label="Ampliar video (Pantalla completa / visor de cine)"
            className="h-auto hover:bg-transparent p-1 hover:text-cyan-400 text-zinc-300 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </Button>
          <Button aria-label="Cerrar" variant="ghost"
            type="button"
            onClick={() => setIsPlayingInline(false)}
            title="Detener reproducción inline"
            className="h-auto hover:bg-transparent p-1 hover:text-red-400 text-zinc-300 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </Button>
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
                  <Button aria-label="Cerrar" variant="ghost"
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="h-auto hover:bg-transparent text-muted-foreground hover:text-foreground p-1 rounded-sm hover:bg-muted transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </Button>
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
        <Button variant="ghost"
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
            aria-label="Ver en pantalla completa / visor de cine"
          className="h-auto hover:bg-transparent absolute top-2 right-2 p-1 rounded bg-black/70 backdrop-blur-md text-zinc-300 hover:text-cyan-400 border border-white/10 opacity-0 group-hover/preview:opacity-100 transition-opacity cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </Button>
      )}

      {/* Centered Telegram-style Circular Play Button for Videos when loaded */}
      {mediaType === "video" && loaded && !hasError && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <Button variant="ghost"
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsPlayingInline(true);
            }}
            title="Reproducir video inline"
            aria-label="Reproducir video inline"
            className="h-auto hover:bg-transparent w-14 h-14 rounded-full bg-black/60 backdrop-blur-md text-white border border-white/20 shadow-2xl flex items-center justify-center cursor-pointer pointer-events-auto group-hover/preview:scale-110 transition-transform active:scale-95"
          >
            <Play className="w-6 h-6 fill-white ml-0.5" />
          </Button>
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
                <Button aria-label="Cerrar" variant="ghost"
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-auto hover:bg-transparent text-muted-foreground hover:text-foreground p-1 rounded-sm hover:bg-muted transition-colors"
                >
                  <X className="w-5 h-5" />
                </Button>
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
