import React from "react";
import { Check, Key, RefreshCw, ShieldAlert, UserPlus } from "lucide-react";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { OptionCard } from "@/shared/components/OptionCard";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui/select";
import { cn } from "@/shared/lib/utils";
import type { ManagedChannel } from "@/features/channels/infrastructure/channelApi";
import type { Chat } from "../../domain/types";

export interface VipModalState {
  isOpen: boolean;
  channelId: number;
  durationDays: number;
  directInvite: boolean;
  autoSendDm: boolean;
  feedback: { message: string; type: "success" | "error" } | null;
}

interface VipAccessDialogProps {
  modal: VipModalState | null;
  chat: Chat | undefined;
  channels: ManagedChannel[];
  isSubmitting: boolean;
  onChange: (patch: Partial<VipModalState>) => void;
  onClose: () => void;
  onConfirm: () => void;
}

const DURATIONS = [
  { value: "1", label: "1 Día (Acceso 24h)" },
  { value: "3", label: "3 Días (Fin de semana)" },
  { value: "7", label: "7 Días (Acceso de Prueba)" },
  { value: "15", label: "15 Días" },
  { value: "30", label: "30 Días (Mensual)" },
  { value: "60", label: "60 Días (Bimestral)" },
  { value: "90", label: "90 Días (Trimestral)" },
  { value: "180", label: "180 Días (Semestral)" },
  { value: "365", label: "365 Días (Anual)" },
];

export const VipAccessDialog: React.FC<VipAccessDialogProps> = ({
  modal,
  chat,
  channels,
  isSubmitting,
  onChange,
  onClose,
  onConfirm,
}) => (
  <Dialog
    open={!!modal?.isOpen}
    onOpenChange={(open) => {
      if (!open) onClose();
    }}
  >
    <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md border-border bg-card max-h-[88dvh] overflow-y-auto p-3.5 sm:p-6">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-base text-foreground">
          <Key className="w-4 h-4 text-primary" />
          Agregar a Canal o Grupo / Pase VIP
        </DialogTitle>
        <DialogDescription className="text-xs text-muted-foreground pt-1">
          Asigná acceso a <strong>{chat?.title}</strong> en una de tus comunidades administradas.
        </DialogDescription>
      </DialogHeader>

      {/* User Preview Mini-Card */}
      {chat && (
        <div className="p-2.5 rounded border border-border bg-secondary/40 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs">
              {(chat.title || "U").charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="font-semibold text-foreground text-xs leading-none">{chat.title}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                {chat.username ? `@${chat.username}` : `ID: ${chat.id}`}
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
            value={String(modal?.channelId || "")}
            onValueChange={(val) => onChange({ channelId: Number(val) })}
          >
            <SelectTrigger className="w-full h-8 text-xs bg-background">
              <SelectValue placeholder="Seleccionar canal o grupo" />
            </SelectTrigger>
            <SelectContent>
              {channels.map((c) => (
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
            value={String(modal?.durationDays || 30)}
            onValueChange={(val) => onChange({ durationDays: Number(val) })}
          >
            <SelectTrigger className="w-full h-8 text-xs bg-background">
              <SelectValue placeholder="Seleccionar duración" />
            </SelectTrigger>
            <SelectContent>
              {DURATIONS.map((d) => (
                <SelectItem key={d.value} value={d.value}>
                  {d.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Entry Mode Toggle */}
        <div className="space-y-1.5 pt-1">
          <label className="font-semibold text-foreground block">Método de Asignación</label>
          <div className="grid grid-cols-2 gap-2">
            <OptionCard
              selected={!modal?.directInvite}
              className="rounded"
              onClick={() => onChange({ directInvite: false })}
            >
              <span className="font-semibold text-[11px] flex items-center gap-1">
                <Key className="w-3 h-3 text-primary" /> Pase VIP (Recomendado)
              </span>
              <span className="text-[11px] text-muted-foreground leading-tight">
                Enlace efímero con aprobación y temporizador
              </span>
            </OptionCard>

            <OptionCard
              selected={Boolean(modal?.directInvite)}
              className="rounded"
              onClick={() => onChange({ directInvite: true })}
            >
              <span className="font-semibold text-[11px] flex items-center gap-1">
                <UserPlus className="w-3 h-3 text-cyan-400" /> Ingreso Directo
              </span>
              <span className="text-[11px] text-muted-foreground leading-tight">
                Agrega al usuario inmediatamente vía MTProto
              </span>
            </OptionCard>
          </div>
        </div>

        {/* Feedback message */}
        {modal?.feedback && (
          <div
            role="status"
            className={cn(
              "p-2.5 rounded text-xs border flex items-center gap-2",
              modal.feedback.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                : "bg-destructive/10 border-destructive/30 text-destructive"
            )}
          >
            {modal.feedback.type === "success" ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>{modal.feedback.message}</span>
          </div>
        )}
      </div>

      <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-border">
        <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting} className="h-8 text-xs">
          Cerrar
        </Button>
        <Button
          variant="default"
          size="sm"
          onClick={onConfirm}
          disabled={isSubmitting || !modal?.channelId}
          className="h-8 text-xs gap-1.5 font-semibold"
        >
          {isSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
          {!modal?.directInvite ? "Generar y Enviar Enlace" : "Agregar Directamente"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
