import React from "react";
import { Bold, Code, Heading, Italic, Link2, Strikethrough, type LucideIcon } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import type { FormatKind } from "@/shared/lib/telegramMarkdown";

const ACTIONS: { kind: FormatKind; label: string; icon: LucideIcon }[] = [
  { kind: "heading", label: "Título", icon: Heading },
  { kind: "bold", label: "Negrita", icon: Bold },
  { kind: "italic", label: "Cursiva", icon: Italic },
  { kind: "strike", label: "Tachado", icon: Strikethrough },
  { kind: "code", label: "Código", icon: Code },
  { kind: "link", label: "Enlace", icon: Link2 },
];

interface FormatToolbarProps {
  onFormat: (kind: FormatKind) => void;
  disabled?: boolean;
}

export const FormatToolbar: React.FC<FormatToolbarProps> = ({ onFormat, disabled }) => (
  <div
    role="toolbar"
    aria-label="Formato de texto"
    className="flex items-center gap-0.5 p-0.5 rounded-md border border-border bg-secondary/40 w-fit"
  >
    {ACTIONS.map(({ kind, label, icon: Icon }) => (
      <Button
        key={kind}
        type="button"
        variant="ghost"
        size="icon"
        disabled={disabled}
        title={label}
        aria-label={label}
        // Keep the textarea focused so its selection survives the click.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onFormat(kind)}
        className="h-7 w-7 text-muted-foreground hover:text-foreground"
      >
        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      </Button>
    ))}
  </div>
);
