import React from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";

interface DeleteMessageDialogProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const DeleteMessageDialog: React.FC<DeleteMessageDialogProps> = ({ open, onConfirm, onCancel }) => (
  <Dialog
    open={open}
    onOpenChange={(next) => {
      if (!next) onCancel();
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
        <Button variant="outline" size="sm" onClick={onCancel} className="h-8 text-xs px-3">
          Cancelar
        </Button>
        <Button variant="destructive" size="sm" onClick={onConfirm} className="h-8 text-xs px-4 gap-1.5 font-medium">
          <Trash2 className="w-3.5 h-3.5" />
          <span>Eliminar mensaje</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
