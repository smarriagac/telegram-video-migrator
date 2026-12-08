import React from "react";
import { AlarmClock, ArrowRight, ChevronLeft, CheckCircle2, Layers, Play, TriangleAlert, Zap } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { DateTimePicker } from "@/shared/components/ui/date-time-picker";
import { OptionCard } from "@/shared/components/OptionCard";
import type { Channel } from "../../domain/types";
import { ChannelPreview } from "./ChannelPreviewCard";
import { pacingLabel } from "./pacing";

export interface DispatchStepProps {
  source?: Channel;
  target?: Channel;
  /** 0 means "the whole channel". */
  selectedCount: number;
  dripDelaySeconds: number;
  activeRulesCount: number;
  isCrossAccount: boolean;
  isScheduleEnabled: boolean;
  onScheduleEnabledChange: (enabled: boolean) => void;
  scheduledAt: string | null;
  onScheduledAtChange: (iso: string | null) => void;
  onBack: () => void;
  onLaunch: () => void;
}

const Tile: React.FC<{ label: string; value: string; tone?: "ok" }> = ({ label, value, tone }) => (
  <div className="rounded-lg border border-border bg-secondary/40 p-3">
    <span className="block text-[11px] uppercase tracking-wider text-muted-foreground">{label}</span>
    <span className={`mt-0.5 block truncate text-sm font-semibold ${tone === "ok" ? "text-emerald-400" : "text-foreground"}`}>
      {value}
    </span>
  </div>
);

const formatWhen = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString();
};

export const DispatchStep: React.FC<DispatchStepProps> = ({
  source,
  target,
  selectedCount,
  dripDelaySeconds,
  activeRulesCount,
  isCrossAccount,
  isScheduleEnabled,
  onScheduleEnabledChange,
  scheduledAt,
  onScheduledAtChange,
  onBack,
  onLaunch,
}) => {
  const missingDate = isScheduleEnabled && !scheduledAt;

  const chooseSchedule = () => {
    onScheduleEnabledChange(true);
    if (!scheduledAt) onScheduledAtChange(new Date(Date.now() + 15 * 60000).toISOString());
  };

  return (
    <div
      data-testid="dispatch-layout"
      className="grid h-full min-h-0 w-full grid-cols-1 content-start gap-4 overflow-y-auto py-2 lg:grid-cols-12"
    >
      <div className="min-w-0 space-y-4 lg:col-span-8 xl:col-span-9">
        {/* Route */}
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-secondary/30 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <Layers className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <h2 className="truncate font-mono text-xs font-semibold uppercase tracking-wider text-foreground">
                Ficha técnica de despacho
              </h2>
            </div>
            <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
              Confirmación de parámetros de transferencia MTProto
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-[1fr_auto_1fr] md:items-start md:p-5">
            <section aria-label="Origen" className="min-w-0 space-y-2">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-foreground">Origen</h3>
              {source && <ChannelPreview channel={source} />}
            </section>

            <div aria-hidden="true" className="hidden items-center justify-center self-center md:flex">
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-secondary/60 text-muted-foreground">
                <ArrowRight className="h-4 w-4" />
              </span>
            </div>

            <section aria-label="Destino" className="min-w-0 space-y-2">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-foreground">Destino</h3>
              {target && <ChannelPreview channel={target} showPermission />}
            </section>
          </div>

          {isCrossAccount && (
            <p className="border-t border-border/70 bg-indigo-500/5 px-4 py-2 text-[11px] text-indigo-400">
              Puente multi-cuenta: el contenido se transfiere entre dos cuentas de Telegram distintas.
            </p>
          )}
        </div>

        {/* Parameters */}
        <section aria-label="Parámetros" className="rounded-xl border border-border bg-card p-4 shadow-sm md:p-5">
          <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-foreground">Parámetros</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Alcance" value={selectedCount > 0 ? `${selectedCount} seleccionados` : "Canal completo"} />
            <Tile label="Filtro idempotente" value="Duplicate Guard activo" tone="ok" />
            <Tile label="Pacing de envío" value={pacingLabel(dripDelaySeconds)} />
            <Tile label="Reglas de texto" value={activeRulesCount > 0 ? `${activeRulesCount} activas` : "Sin reglas"} />
          </div>
        </section>

        {/* When */}
        <section aria-label="Cuándo ejecutar" className="rounded-xl border border-border bg-card p-4 shadow-sm md:p-5">
          <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-foreground">
            Cuándo ejecutar
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <OptionCard
              selected={!isScheduleEnabled}
              className="rounded-lg p-3"
              onClick={() => onScheduleEnabledChange(false)}
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                <Zap className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Ahora
              </span>
              <span className="text-[11px] leading-tight text-muted-foreground">
                El trabajo comienza de forma inmediata al iniciar.
              </span>
            </OptionCard>
            <OptionCard selected={isScheduleEnabled} className="rounded-lg p-3" onClick={chooseSchedule}>
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                <AlarmClock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Programar
              </span>
              <span className="text-[11px] leading-tight text-muted-foreground">
                Se ejecuta en la fecha y hora que elijas.
              </span>
            </OptionCard>
          </div>
          {isScheduleEnabled && (
            <div className="mt-3">
              <DateTimePicker
                value={scheduledAt}
                onChange={(date) => onScheduledAtChange(date ? date.toISOString() : null)}
                placeholder="Definir fecha y hora de ejecución..."
              />
            </div>
          )}
        </section>
      </div>

      {/* Summary */}
      <aside
        aria-label="Resumen de despacho"
        className="min-w-0 lg:sticky lg:top-0 lg:col-span-4 lg:self-start xl:col-span-3"
      >
        <div className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-sm md:p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-foreground">Resumen</h2>
            <span className="rounded border border-border bg-secondary/60 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
              Paso 3 de 3
            </span>
          </div>

          <dl className="space-y-1.5 text-[11px]">
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Origen</dt>
              <dd className="truncate font-medium text-foreground">{source?.title ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Destino</dt>
              <dd className="truncate font-medium text-foreground">{target?.title ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Cuándo</dt>
              <dd className="font-medium text-foreground">
                {isScheduleEnabled ? `Programado${scheduledAt ? `: ${formatWhen(scheduledAt)}` : ""}` : "Ejecución inmediata"}
              </dd>
            </div>
          </dl>

          <p className="flex items-center gap-1.5 text-[11px] text-emerald-500">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Parámetros verificados
          </p>

          {missingDate && (
            <p role="status" className="text-[11px] text-muted-foreground">
              Elegí fecha y hora para programar el despacho.
            </p>
          )}
          {target && !target.can_post && (
            <p
              role="status"
              className="flex items-start gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-500 dark:text-amber-300"
            >
              <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              El destino es de solo lectura: no vas a poder publicar ahí.
            </p>
          )}

          <div className="space-y-2">
            <Button
              type="button"
              disabled={missingDate}
              onClick={onLaunch}
              className="h-10 w-full gap-1.5 text-xs font-semibold"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              {isScheduleEnabled ? "Programar Despacho MTProto" : "Iniciar Proceso de Clonación"}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onBack} className="h-9 w-full gap-1.5 font-mono text-xs">
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Modificar selección
            </Button>
          </div>
        </div>
      </aside>
    </div>
  );
};
