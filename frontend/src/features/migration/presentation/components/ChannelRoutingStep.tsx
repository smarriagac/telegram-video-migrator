import React from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Circle,
  DownloadCloud,
  History,
  Layers,
  Sparkles,
  TriangleAlert,
  UploadCloud,
} from "lucide-react";
import { ChatAvatar } from "@/shared/components/ui/chat-avatar";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Switch } from "@/shared/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui/select";
import { cn } from "@/shared/lib/utils";
import type { Channel } from "../../domain/types";
import { SearchableChannelSelect } from "./SearchableChannelSelect";
import { InlineCaptionRules } from "./InlineCaptionRules";
import { InlineCloningHistory } from "./InlineCloningHistory";
import { InlineDirectUpload } from "./InlineDirectUpload";
import { MediaIngestionModal } from "./MediaIngestionModal";

export type WorkbenchTab = "none" | "rules" | "history" | "upload" | "ingest";

export interface ChannelRoutingStepProps {
  channels: Channel[];
  selectedSourceId: number | null;
  selectedTargetId: number | null;
  onSelectSource: (id: number | null) => void;
  onSelectTarget: (id: number | null) => void;
  isBusy: boolean;
  totalClones: number;
  workbenchTab: WorkbenchTab;
  onWorkbenchTabChange: (tab: WorkbenchTab) => void;
  activeRulesCount: number;
  dripDelaySeconds: number;
  onDripDelayChange: (seconds: number) => void;
  autoSyncActive: boolean;
  isLoadingAutoSync: boolean;
  onToggleAutoSync: (enabled: boolean) => void;
  canContinue: boolean;
  onContinue: () => void;
  onChannelsRefresh: () => void;
}

const PACING: { value: string; label: string }[] = [
  { value: "0", label: "Inmediato (2s)" },
  { value: "60", label: "Goteo 1 min" },
  { value: "300", label: "Goteo 5 min" },
  { value: "900", label: "Goteo 15 min" },
  { value: "1800", label: "Goteo 30 min" },
];

const pacingLabel = (seconds: number) => PACING.find((p) => p.value === String(seconds))?.label ?? `${seconds}s`;

const ChannelPreview: React.FC<{ channel: Channel; showPermission?: boolean }> = ({ channel, showPermission }) => (
  <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-secondary/40 p-3">
    <ChatAvatar
      id={channel.id}
      title={channel.title}
      accountId={channel.account_id}
      className="h-12 w-12 shrink-0 rounded-lg"
    />
    <div className="min-w-0 flex-1 space-y-1">
      <span className="block truncate text-sm font-semibold text-foreground">{channel.title}</span>
      <span className="block truncate font-mono text-[11px] text-muted-foreground">
        {channel.username ? `@${channel.username}` : `ID: ${channel.id}`}
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className="font-mono text-[11px]">
          {channel.type === "channel" ? "Canal" : "Grupo"}
        </Badge>
        {channel.account_name && (
          <Badge variant="secondary" className="font-mono text-[11px]">
            {channel.account_name}
          </Badge>
        )}
        {showPermission &&
          (channel.can_post ? (
            <Badge variant="admin" className="font-mono text-[11px]">
              Permiso OK
            </Badge>
          ) : (
            <Badge variant="destructive" className="font-mono text-[11px]">
              Solo lectura
            </Badge>
          ))}
      </div>
    </div>
  </div>
);

const ToolButton: React.FC<{
  active: boolean;
  tone: "primary" | "pink";
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}> = ({ active, tone, icon, label, onClick }) => (
  <Button
    type="button"
    variant="ghost"
    size="sm"
    aria-pressed={active}
    onClick={onClick}
    className={cn(
      "h-7 gap-1.5 px-2 font-mono text-[11px]",
      tone === "pink"
        ? active
          ? "bg-pink-600 text-white hover:bg-pink-600"
          : "text-pink-400 hover:bg-pink-500/10"
        : active
        ? "bg-primary text-primary-foreground hover:bg-primary"
        : "text-primary hover:bg-primary/10"
    )}
  >
    {icon}
    {label}
  </Button>
);

const SummaryRow: React.FC<{ done: boolean; label: string; value: string }> = ({ done, label, value }) => (
  <li className="flex items-start gap-2 text-xs">
    {done ? (
      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
    ) : (
      <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/50" aria-hidden="true" />
    )}
    <span className="min-w-0">
      <span className="block text-[11px] uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className={cn("block truncate font-medium", done ? "text-foreground" : "text-muted-foreground")}>{value}</span>
    </span>
  </li>
);

export const ChannelRoutingStep: React.FC<ChannelRoutingStepProps> = ({
  channels,
  selectedSourceId,
  selectedTargetId,
  onSelectSource,
  onSelectTarget,
  isBusy,
  totalClones,
  workbenchTab,
  onWorkbenchTabChange,
  activeRulesCount,
  dripDelaySeconds,
  onDripDelayChange,
  autoSyncActive,
  isLoadingAutoSync,
  onToggleAutoSync,
  canContinue,
  onContinue,
  onChannelsRefresh,
}) => {
  const source = channels.find((c) => c.id === selectedSourceId);
  const target = channels.find((c) => c.id === selectedTargetId);
  const bothChosen = Boolean(selectedSourceId && selectedTargetId && selectedSourceId !== selectedTargetId);

  const toggleTab = (tab: WorkbenchTab) => onWorkbenchTabChange(workbenchTab === tab ? "none" : tab);

  const blocker = !selectedSourceId
    ? "Elegí un canal de origen."
    : !selectedTargetId
    ? "Elegí un canal de destino."
    : selectedSourceId === selectedTargetId
    ? "El origen y el destino deben ser distintos."
    : null;

  return (
    <div
      data-testid="routing-layout"
      className="grid h-full min-h-0 w-full grid-cols-1 content-start gap-4 overflow-y-auto py-2 lg:grid-cols-12"
    >
      <div className="min-w-0 space-y-4 lg:col-span-8 xl:col-span-9">
        {/* Route: origin -> destination */}
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-secondary/30 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <Layers className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <h2 className="truncate font-mono text-xs font-semibold uppercase tracking-wider text-foreground">
                Ruta de clonación
              </h2>
            </div>
            <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
              Extracción por referencia MTProto
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-[1fr_auto_1fr] md:items-start md:p-5">
            <section aria-label="Canal origen" className="min-w-0 space-y-3">
              <div className="flex min-h-7 items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-foreground">
                  <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-[11px] text-primary">1</span>
                  Canal origen
                </h3>
                {selectedSourceId && (
                  <ToolButton
                    active={workbenchTab === "history"}
                    tone="primary"
                    icon={<History className="h-3 w-3" aria-hidden="true" />}
                    label={`Auditar historial (${totalClones})`}
                    onClick={() => toggleTab("history")}
                  />
                )}
              </div>
              <SearchableChannelSelect
                disabled={isBusy}
                value={selectedSourceId}
                onChange={onSelectSource}
                channels={channels}
                disabledId={selectedTargetId}
                placeholder="Seleccionar canal de extracción..."
                accentColor="cyan"
              />
              {source ? (
                <ChannelPreview channel={source} />
              ) : (
                <p className="rounded-lg border border-dashed border-border/70 p-3 text-[11px] leading-relaxed text-muted-foreground">
                  Elegí el canal desde el cual querés transferir publicaciones y videos sin descargarlos a tu disco.
                </p>
              )}
            </section>

            <div aria-hidden="true" className="hidden items-center justify-center self-center md:flex">
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-secondary/60 text-muted-foreground">
                <ArrowRight className="h-4 w-4" />
              </span>
            </div>

            <section aria-label="Canal destino" className="min-w-0 space-y-3">
              <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-foreground">
                  <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-[11px] text-primary">2</span>
                  Canal destino
                </h3>
                {selectedTargetId && (
                  <div className="flex items-center gap-1">
                    <ToolButton
                      active={workbenchTab === "ingest"}
                      tone="pink"
                      icon={<DownloadCloud className="h-3 w-3" aria-hidden="true" />}
                      label="TikTok/Reels"
                      onClick={() => toggleTab("ingest")}
                    />
                    <ToolButton
                      active={workbenchTab === "upload"}
                      tone="primary"
                      icon={<UploadCloud className="h-3 w-3" aria-hidden="true" />}
                      label="Desde PC"
                      onClick={() => toggleTab("upload")}
                    />
                  </div>
                )}
              </div>
              <SearchableChannelSelect
                disabled={isBusy}
                value={selectedTargetId}
                onChange={onSelectTarget}
                channels={channels}
                disabledId={selectedSourceId}
                placeholder="Seleccionar canal receptor..."
                accentColor="cyan"
              />
              {target ? (
                <ChannelPreview channel={target} showPermission />
              ) : (
                <p className="rounded-lg border border-dashed border-border/70 p-3 text-[11px] leading-relaxed text-muted-foreground">
                  Elegí el canal propio o comunidad donde se publicará el contenido clonado.
                </p>
              )}
            </section>
          </div>
        </div>

        {/* Send options */}
        <section aria-label="Opciones de envío" className="rounded-xl border border-border bg-card p-4 shadow-sm md:p-5">
          <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-foreground">
            Opciones de envío
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-foreground">Reglas de texto</span>
              <Button
                type="button"
                variant={workbenchTab === "rules" ? "default" : "outline"}
                size="sm"
                aria-pressed={workbenchTab === "rules"}
                onClick={() => toggleTab("rules")}
                className="h-8 w-full justify-between gap-1.5 px-3 font-mono text-xs"
              >
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Reglas de texto
                </span>
                <Badge variant={activeRulesCount > 0 ? "admin" : "secondary"} className="px-1 py-0 text-[11px]">
                  {activeRulesCount > 0 ? `${activeRulesCount} activas` : "Inactivas"}
                </Badge>
              </Button>
              <p className="text-[11px] leading-snug text-muted-foreground">
                Limpiá enlaces y menciones o agregá encabezado y firma antes de publicar.
              </p>
            </div>

            <div className="space-y-1.5">
              <span id="pacing-label" className="block text-[11px] font-semibold text-foreground">
                Pacing
              </span>
              <Select value={String(dripDelaySeconds)} onValueChange={(v) => onDripDelayChange(Number(v))}>
                <SelectTrigger aria-label="Pacing" className="h-8 border-border bg-card px-2.5 font-mono text-xs">
                  <SelectValue>{pacingLabel(dripDelaySeconds)}</SelectValue>
                </SelectTrigger>
                <SelectContent className="border-border bg-popover font-mono text-xs">
                  {PACING.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] leading-snug text-muted-foreground">
                Cada cuánto se publica cada elemento. El goteo protege tu cuenta de límites.
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-foreground">Auto-Sync en vivo</span>
              {bothChosen ? (
                <div className="flex h-8 items-center gap-2">
                  <Switch
                    checked={autoSyncActive}
                    onCheckedChange={onToggleAutoSync}
                    disabled={isLoadingAutoSync}
                    aria-label="Auto-Sync en vivo"
                  />
                  <span className="font-mono text-xs text-muted-foreground">{autoSyncActive ? "Activado" : "Desactivado"}</span>
                </div>
              ) : (
                <p className="flex h-8 items-center text-[11px] text-muted-foreground">
                  Disponible al elegir origen y destino distintos.
                </p>
              )}
              <p className="text-[11px] leading-snug text-muted-foreground">
                Copia automáticamente lo nuevo que se publique en el origen.
              </p>
            </div>
          </div>
        </section>

        {/* Workbench */}
        <div className="w-full">
          {workbenchTab === "rules" && <InlineCaptionRules onClose={() => onWorkbenchTabChange("none")} />}
          {workbenchTab === "history" && <InlineCloningHistory onClose={() => onWorkbenchTabChange("none")} />}
          {workbenchTab === "upload" && (
            <InlineDirectUpload
              targetChannelId={selectedTargetId}
              targetChannelTitle={target?.title}
              onClose={() => onWorkbenchTabChange("none")}
            />
          )}
          <MediaIngestionModal
            isOpen={workbenchTab === "ingest"}
            onClose={() => onWorkbenchTabChange("none")}
            channels={channels}
            selectedTargetId={selectedTargetId}
            onSuccess={onChannelsRefresh}
          />
          {workbenchTab === "none" && (
            <p className="select-none rounded-xl border border-dashed border-border/80 bg-secondary/10 p-3 text-[11px] text-muted-foreground">
              <strong className="font-mono text-foreground">Mesa de Trabajo:</strong> abrí las reglas de texto, auditá el
              historial o subí contenido propio desde las acciones de cada canal.
            </p>
          )}
        </div>
      </div>

      {/* Summary */}
      <aside
        aria-label="Resumen de la operación"
        className="min-w-0 lg:sticky lg:top-0 lg:col-span-4 lg:self-start xl:col-span-3"
      >
        <div className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-sm md:p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-foreground">Resumen</h2>
            <span className="rounded border border-border bg-secondary/60 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
              Paso 1 de 3
            </span>
          </div>

          <ul className="space-y-3">
            <SummaryRow done={Boolean(source)} label="Origen" value={source?.title ?? "Sin elegir"} />
            <SummaryRow done={Boolean(target)} label="Destino" value={target?.title ?? "Sin elegir"} />
          </ul>

          <dl className="space-y-1.5 border-t border-border pt-3 text-[11px]">
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Texto</dt>
              <dd className="font-medium text-foreground">
                {activeRulesCount > 0 ? `${activeRulesCount} reglas activas` : "Sin reglas de texto"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Ritmo</dt>
              <dd className="font-medium text-foreground">{pacingLabel(dripDelaySeconds)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Sincronización</dt>
              <dd className="font-medium text-foreground">{autoSyncActive ? "Auto-Sync activado" : "Auto-Sync desactivado"}</dd>
            </div>
          </dl>

          {blocker && (
            <p role="status" className="text-[11px] text-muted-foreground">
              {blocker}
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

          <Button
            type="button"
            disabled={!canContinue}
            onClick={onContinue}
            className="h-10 w-full gap-1.5 text-xs font-semibold"
          >
            Continuar a Selección de Videos
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </aside>
    </div>
  );
};
