import React, { useRef } from "react";
import { DownloadCloud, Loader2, Lock, Paperclip, Send } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";

interface MessageComposerProps {
  canPost: boolean;
  text: string;
  selectedFile: File | null;
  isUploading: boolean;
  onTextChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onFileSelected: (file: File) => void;
  onOpenIngestion: () => void;
}

export const MessageComposer: React.FC<MessageComposerProps> = ({
  canPost,
  text,
  selectedFile,
  isUploading,
  onTextChange,
  onSubmit,
  onFileSelected,
  onOpenIngestion,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!canPost) {
    return (
      <div className="p-3 border-t border-border bg-secondary/40 flex items-center justify-center gap-2 text-muted-foreground text-xs shrink-0 font-medium">
        <Lock className="w-4 h-4 text-amber-500 shrink-0" />
        <span>Este canal o grupo es de solo lectura. No tenés permisos para publicar mensajes aquí.</span>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="p-2.5 border-t border-border bg-card flex items-center gap-2 shrink-0">
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onFileSelected(file);
          }
          e.target.value = "";
        }}
        accept="video/*,image/*,.pdf,.doc,.docx,.zip,.tar,.gz,.txt"
        className="hidden"
      />
      <Button
        aria-label="Adjuntar video, foto o archivo local"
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
        onClick={onOpenIngestion}
        disabled={isUploading}
        className="h-8 px-2 text-pink-400 hover:text-pink-300 hover:bg-pink-500/10 shrink-0 flex items-center gap-1 font-mono text-[11px] cursor-pointer"
        title="Ingestar video desde TikTok, Instagram Reels o YouTube Shorts directo a este chat"
      >
        <DownloadCloud className="w-4 h-4" />
        <span className="hidden sm:inline">TikTok/Reels</span>
      </Button>
      <Input
        type="text"
        value={text}
        onChange={(e) => onTextChange(e.target.value)}
        placeholder={
          selectedFile ? "Añadir un comentario o caption al archivo..." : "Escribí un mensaje..."
        }
        disabled={isUploading}
        className="flex-1 bg-secondary/60 rounded-md px-3 py-1.5 h-8"
        aria-label="Mensaje a enviar"
      />
      <Button
        type="submit"
        size="sm"
        aria-label={isUploading ? "Subiendo..." : selectedFile ? "Publicar" : "Enviar"}
        disabled={isUploading || (!text.trim() && !selectedFile)}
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
  );
};
