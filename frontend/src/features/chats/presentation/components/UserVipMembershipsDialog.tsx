import React from "react";
import { Key } from "lucide-react";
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
import type { ManagedChannel, VipMembership } from "@/features/channels/infrastructure/channelApi";

interface UserVipMembershipsDialogProps {
  open: boolean;
  chatTitle: string;
  memberships: VipMembership[];
  channels: ManagedChannel[];
  onOpenChange: (open: boolean) => void;
}

export const UserVipMembershipsDialog: React.FC<UserVipMembershipsDialogProps> = ({
  open,
  chatTitle,
  memberships,
  channels,
  onOpenChange,
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md border-border bg-card max-h-[88dvh] overflow-y-auto p-3.5 sm:p-6">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-base text-foreground">
          <Key className="w-4 h-4 text-cyan-400" />
          <span>Canales VIP de {chatTitle || "Usuario"}</span>
        </DialogTitle>
        <DialogDescription className="text-xs text-muted-foreground">
          Canales y grupos a los que este usuario tiene pase o invitación VIP asociada.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-2 py-2 max-h-64 overflow-y-auto">
        {memberships.map((m) => {
          const ch = channels.find((c) => c.id === m.channel_id);
          return (
            <div key={m.id} className="p-2.5 rounded-md border border-border bg-secondary/30 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">{ch?.title || `Canal ${m.channel_id}`}</span>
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
        <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="text-xs">
          Cerrar
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
