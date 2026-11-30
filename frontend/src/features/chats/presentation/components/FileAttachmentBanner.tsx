import React from "react";
import { FileText, FileVideo, X } from "lucide-react";
import { Button } from "@/shared/components/ui/button";

interface FileAttachmentBannerProps {
  file: File;
  previewUrl: string | null;
  onRemove: () => void;
}

export const FileAttachmentBanner: React.FC<FileAttachmentBannerProps> = ({ file, previewUrl, onRemove }) => (
  <div className="p-2 px-3 bg-secondary/50 border-t border-border flex items-center justify-between gap-3 shrink-0">
    <div className="flex items-center gap-2.5 min-w-0">
      {previewUrl ? (
        file.type.startsWith("image/") ? (
          <img
            src={previewUrl}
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
        <p className="text-xs font-medium text-foreground truncate">{file.name}</p>
        <p className="text-[11px] text-muted-foreground font-mono">
          {(file.size / (1024 * 1024)).toFixed(2)} MB • {file.type || "Archivo local"}
        </p>
      </div>
    </div>
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onRemove}
      className="h-7 w-7 text-muted-foreground hover:text-foreground"
      title="Quitar archivo adjunto"
      aria-label="Quitar archivo adjunto"
    >
      <X className="w-4 h-4" aria-hidden="true" />
    </Button>
  </div>
);
