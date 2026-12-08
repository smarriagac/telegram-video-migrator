import React from "react";
import { ChevronsDown, Loader2, RefreshCw, Square } from "lucide-react";
import { Button } from "@/shared/components/ui/button";

export interface MessagePaginationFooterProps {
  shownCount: number;
  loadedCount: number;
  isLoadingMore: boolean;
  isLoadingAll: boolean;
  onLoadMore: () => void;
  onLoadAll: () => void;
  onCancelLoadAll: () => void;
}

export const MessagePaginationFooter: React.FC<MessagePaginationFooterProps> = ({
  shownCount,
  loadedCount,
  isLoadingMore,
  isLoadingAll,
  onLoadMore,
  onLoadAll,
  onCancelLoadAll,
}) => (
  <div className="shrink-0 pt-2 flex flex-col sm:flex-row items-center justify-between gap-2 border-t border-border">
    <span className="text-[11px] font-mono text-muted-foreground">
      Mostrando {shownCount} mensajes (cargados {loadedCount} de este canal)
    </span>

    {isLoadingAll ? (
      <div className="flex items-center gap-2">
        <span
          role="status"
          aria-live="polite"
          className="flex items-center gap-1.5 text-[11px] font-mono text-primary"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          Cargando todo… {loadedCount} mensajes cargados
        </span>
        <Button type="button" variant="outline" size="sm" onClick={onCancelLoadAll} className="h-8 gap-1.5 px-3 text-xs">
          <Square className="h-3 w-3" aria-hidden="true" />
          Detener
        </Button>
      </div>
    ) : (
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isLoadingMore}
          onClick={onLoadMore}
          className="h-8 gap-1.5 border border-border bg-secondary px-4 text-xs font-semibold text-foreground transition-all hover:border-primary/40 hover:bg-secondary/80 hover:text-primary"
        >
          {isLoadingMore ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
              Cargando más mensajes...
            </>
          ) : (
            <>
              <RefreshCw className="h-3 w-3 text-primary" aria-hidden="true" />
              Cargar más mensajes (+100)
            </>
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isLoadingMore}
          onClick={onLoadAll}
          title="Trae el resto de los mensajes del canal por tandas de 100; podés detenerlo cuando quieras"
          className="h-8 gap-1.5 px-3 text-xs font-semibold"
        >
          <ChevronsDown className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Cargar todo
        </Button>
      </div>
    )}
  </div>
);
