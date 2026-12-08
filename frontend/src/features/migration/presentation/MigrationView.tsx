import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronLeft,
  Layers,
  Play,
  RotateCcw,
  StopCircle,
  Terminal,
} from "lucide-react";
import { useMigrationStore } from "../application/useMigrationStore";
import { useMigrationStream } from "../application/useMigrationStream";
import { ChannelRoutingStep } from "./components/ChannelRoutingStep";
import { MessageSelector } from "./components/MessageSelector";
import { ScheduledSuccessModal } from "./components/ScheduledSuccessModal";
import { DateTimePicker } from "@/shared/components/ui/date-time-picker";
import { ChatAvatar } from "@/shared/components/ui/chat-avatar";
import { Button } from "@/shared/components/ui/button";
import { Progress } from "@/shared/components/ui/progress";
import { Switch } from "@/shared/components/ui/switch";
import { Badge } from "@/shared/components/ui/badge";
import { cn } from "@/shared/lib/utils";

type WizardStep = "channels" | "content" | "review";

interface WizardViewState {
  currentStep: WizardStep;
  workbenchTab: "none" | "rules" | "history" | "upload" | "ingest";
  isScheduleEnabled: boolean;
  scheduledSuccess: {
    jobId: string;
    sourceTitle: string;
    targetTitle: string;
    scheduledAt: string;
    itemCount: number | "all";
  } | null;
}

export const MigrationView: React.FC = () => {
  const navigate = useNavigate();

  // STRICT ARCHITECTURAL CONSTRAINT: Exactly 1 useState hook (consolidated wizard state)
  const [wizardState, setWizardState] = useState<WizardViewState>({
    currentStep: "channels",
    workbenchTab: "none",
    isScheduleEnabled: false,
    scheduledSuccess: null,
  });

  // Domain Store
  const channels = useMigrationStore((state) => state.channels);
  const selectedSourceId = useMigrationStore((state) => state.selectedSourceId);
  const selectedTargetId = useMigrationStore((state) => state.selectedTargetId);
  const selectedMessageIds = useMigrationStore((state) => state.selectedMessageIds);
  const selectSource = useMigrationStore((state) => state.selectSource);
  const selectTarget = useMigrationStore((state) => state.selectTarget);
  const isLoading = useMigrationStore((state) => state.isLoadingChannels);
  const activeJob = useMigrationStore((state) => state.activeJob);
  const progress = useMigrationStore((state) => state.progress);
  const queueStatus = useMigrationStore((state) => state.queueStatus);
  const cancelMigration = useMigrationStore((state) => state.cancelMigration);
  const resetJob = useMigrationStore((state) => state.resetJob);
  const logs = useMigrationStore((state) => state.logs);
  const history = useMigrationStore((state) => state.channelCloningHistory);
  const autoSyncStatus = useMigrationStore((state) => state.autoSyncStatus);
  const isLoadingAutoSync = useMigrationStore((state) => state.isLoadingAutoSync);
  const toggleAutoSync = useMigrationStore((state) => state.toggleAutoSync);
  const captionRules = useMigrationStore((state) => state.captionRules);
  const dripDelaySeconds = useMigrationStore((state) => state.dripDelaySeconds);
  const setDripDelaySeconds = useMigrationStore((state) => state.setDripDelaySeconds);
  const scheduledAt = useMigrationStore((state) => state.scheduledAt);
  const setScheduledAt = useMigrationStore((state) => state.setScheduledAt);
  const fetchChannels = useMigrationStore((state) => state.fetchChannels);
  const startMigration = useMigrationStore((state) => state.startMigration);
  const error = useMigrationStore((state) => state.error);

  // Hook connecting SSE streaming lifecycle
  useMigrationStream(activeJob?.job_id ?? null);

  useEffect(() => {
    fetchChannels();
  }, [fetchChannels]);

  const sourceChannel = useMemo(
    () => channels.find((c) => c.id === selectedSourceId),
    [channels, selectedSourceId]
  );
  const targetChannel = useMemo(
    () => channels.find((c) => c.id === selectedTargetId),
    [channels, selectedTargetId]
  );

  const isCrossAccount = Boolean(
    sourceChannel && targetChannel && sourceChannel.account_id !== targetChannel.account_id
  );

  const isScheduled = activeJob?.status === "SCHEDULED";
  const isRunning = activeJob?.status === "RUNNING" || activeJob?.status === "PAUSED_FLOOD_WAIT";
  const isFinished =
    activeJob?.status === "COMPLETED" ||
    activeJob?.status === "FAILED" ||
    activeJob?.status === "CANCELLED";

  const isExecutionMode = Boolean(activeJob || isRunning);

  const activeRulesCount = [
    captionRules.strip_links,
    captionRules.strip_all_mentions,
    Boolean(captionRules.replace_mentions && Object.keys(captionRules.replace_mentions).length > 0),
    Boolean(captionRules.remove_words && captionRules.remove_words.length > 0),
    Boolean(captionRules.prepend_header),
    Boolean(captionRules.append_signature),
  ].filter(Boolean).length;

  const canGoToContent = Boolean(selectedSourceId && selectedTargetId && selectedSourceId !== selectedTargetId);

  const handleLaunchMigration = async () => {
    const plannedSchedule = wizardState.isScheduleEnabled ? scheduledAt : null;
    const count = selectedMessageIds.length > 0 ? selectedMessageIds.length : "all";

    const jobId = await startMigration();

    if (jobId && plannedSchedule) {
      setWizardState((prev) => ({
        ...prev,
        scheduledSuccess: {
          jobId,
          sourceTitle: sourceChannel?.title || String(selectedSourceId),
          targetTitle: targetChannel?.title || String(selectedTargetId),
          scheduledAt: plannedSchedule,
          itemCount: count,
        },
      }));
    }
  };

  const stats = progress?.queue_stats || queueStatus?.stats || {
    total: activeJob?.total_videos || 0,
    pending: Math.max(0, (activeJob?.total_videos || 0) - (activeJob?.processed_videos || 0)),
    in_progress: 0,
    completed: activeJob?.processed_videos || 0,
    failed: 0,
    skipped: 0,
  };

  const percentage =
    progress?.percentage ??
    (activeJob?.total_videos && activeJob.total_videos > 0
      ? Math.round((activeJob.processed_videos / activeJob.total_videos) * 100)
      : 0);

  return (
    <div className="w-full h-full flex flex-col space-y-2.5 sm:space-y-3 min-h-0 overflow-hidden">
      {/* Industrial Step Track */}
      {!isExecutionMode && (
        <div className="border-b border-border/70 pb-2.5 flex items-center justify-between shrink-0 select-none gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2 sm:gap-3 text-xs shrink-0">
            {/* Step 1 */}
            <Button variant="ghost"
              type="button"
              onClick={() => setWizardState((s) => ({ ...s, currentStep: "channels" }))}
              className={cn(
"h-auto hover:bg-transparent",
                "flex items-center gap-1.5 sm:gap-2 font-mono transition-colors cursor-pointer shrink-0",
                wizardState.currentStep === "channels"
                  ? "text-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span
                className={cn(
                  "w-2 h-2 rounded-full transition-all",
                  wizardState.currentStep === "channels"
                    ? "bg-primary scale-125"
                    : canGoToContent
                    ? "bg-primary/50"
                    : "bg-muted-foreground/40"
                )}
              />
              <span>Canales</span>
            </Button>

            <span className="text-muted-foreground/30 font-mono text-[11px]">───</span>

            {/* Step 2 */}
            <Button variant="ghost"
              type="button"
              disabled={!canGoToContent}
              onClick={() => canGoToContent && setWizardState((s) => ({ ...s, currentStep: "content" }))}
              className={cn(
"h-auto hover:bg-transparent",
                "flex items-center gap-1.5 sm:gap-2 font-mono transition-colors shrink-0",
                wizardState.currentStep === "content"
                  ? "text-primary font-semibold cursor-pointer"
                  : canGoToContent
                  ? "text-muted-foreground hover:text-foreground cursor-pointer"
                  : "text-muted-foreground/40 cursor-not-allowed"
              )}
            >
              <span
                className={cn(
                  "w-2 h-2 rounded-full transition-all",
                  wizardState.currentStep === "content"
                    ? "bg-primary scale-125"
                    : wizardState.currentStep === "review"
                    ? "bg-primary/50"
                    : "bg-muted-foreground/40"
                )}
              />
              <span className="hidden sm:inline">Selección de Videos</span>
              <span className="sm:hidden">Videos</span>
              {selectedMessageIds.length > 0 && (
                <span className="text-[11px] bg-primary/10 text-primary px-1.5 py-0.2 rounded border border-primary/20">
                  {selectedMessageIds.length}
                </span>
              )}
            </Button>

            <span className="text-muted-foreground/30 font-mono text-[11px]">───</span>

            {/* Step 3 */}
            <Button variant="ghost"
              type="button"
              disabled={!canGoToContent}
              onClick={() => canGoToContent && setWizardState((s) => ({ ...s, currentStep: "review" }))}
              className={cn(
"h-auto hover:bg-transparent",
                "flex items-center gap-1.5 sm:gap-2 font-mono transition-colors shrink-0",
                wizardState.currentStep === "review"
                  ? "text-primary font-semibold cursor-pointer"
                  : canGoToContent
                  ? "text-muted-foreground hover:text-foreground cursor-pointer"
                  : "text-muted-foreground/40 cursor-not-allowed"
              )}
            >
              <span
                className={cn(
                  "w-2 h-2 rounded-full transition-all",
                  wizardState.currentStep === "review"
                    ? "bg-primary scale-125"
                    : "bg-muted-foreground/40"
                )}
              />
              <span className="hidden sm:inline">Confirmación y Despacho</span>
              <span className="sm:hidden">Confirmar</span>
            </Button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isCrossAccount ? (
              <Badge variant="outline" className="text-[11px] bg-indigo-500/10 text-indigo-400 border-indigo-500/30 font-mono hidden sm:inline-flex">
                Puente Multi-Cuenta
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[11px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-mono hidden sm:inline-flex">
                Directo MTProto
              </Badge>
            )}
          </div>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center justify-between shrink-0 animate-in fade-in font-mono"
        >
          <span>{error}</span>
        </div>
      )}

      {/* Main Stage */}
      <div className="flex-1 min-h-0 w-full overflow-hidden flex flex-col">
        {/* ================= STEP 4: ACTIVE EXECUTION & MONITOR ================= */}
        {isExecutionMode ? (
          <div className="max-w-4xl mx-auto w-full h-full min-h-0 overflow-y-auto space-y-4 py-2">
            <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden flex flex-col">
              <div className="px-5 py-3.5 border-b border-border bg-secondary/30 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
                    <Layers className="w-4 h-4 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="font-mono text-xs font-semibold text-foreground uppercase tracking-wider">
                      {isFinished ? "Clonación Finalizada" : isScheduled ? "Migración Programada" : "Clonación en Ejecución"}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      {sourceChannel?.title || "Origen"} → {targetChannel?.title || "Destino"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {isRunning ? (
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => cancelMigration()}
                      className="h-8 text-xs font-semibold gap-1.5 shadow-sm cursor-pointer"
                    >
                      <StopCircle className="w-3.5 h-3.5" />
                      <span>Detener</span>
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => resetJob()}
                      className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Nueva Migración</span>
                    </Button>
                  )}
                </div>
              </div>

              <div className="p-5 space-y-4">
                {/* Progress Bar & Percentage */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-muted-foreground">Progreso de la cola:</span>
                    <span className="text-primary font-bold text-sm">{percentage}%</span>
                  </div>
                  <Progress value={percentage} aria-label="Progreso" className="h-2" />
                  {progress?.message && (
                    <p className="text-[11px] text-muted-foreground font-mono truncate">{progress.message}</p>
                  )}
                </div>

                {/* Queue Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono text-xs">
                  <div className="p-2.5 rounded-lg bg-secondary/40 border border-border">
                    <span className="text-muted-foreground text-[11px] block uppercase">Total</span>
                    <span className="text-foreground font-bold text-sm">{stats.total}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-secondary/40 border border-border">
                    <span className="text-muted-foreground text-[11px] block uppercase">Pendientes</span>
                    <span className="text-foreground font-bold text-sm">{stats.pending}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                    <span className="text-emerald-500/80 text-[11px] block uppercase">Éxito</span>
                    <span className="font-bold text-sm">{stats.completed}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400">
                    <span className="text-rose-500/80 text-[11px] block uppercase">Fallo</span>
                    <span className="font-bold text-sm">{stats.failed}</span>
                  </div>
                </div>

                {/* Live Console Logs */}
                <div className="border border-border rounded-lg bg-black/60 p-3 space-y-1 font-mono text-[11px] max-h-44 overflow-y-auto">
                  <div className="flex items-center gap-1.5 text-muted-foreground pb-1 border-b border-white/10 text-[11px]">
                    <Terminal className="w-3 h-3" />
                    <span>Consola de eventos en vivo</span>
                  </div>
                  {logs.length === 0 ? (
                    <p className="text-zinc-500 italic py-2 text-center">Esperando eventos de streaming MTProto...</p>
                  ) : (
                    logs.slice(0, 30).map((l) => (
                      <div key={l.id} className="truncate">
                        <span className="text-zinc-500">[{l.timestamp}]</span>{" "}
                        <span
                          className={
                            l.level === "error"
                              ? "text-rose-400"
                              : l.level === "warn"
                              ? "text-amber-400"
                              : l.level === "success"
                              ? "text-emerald-400"
                              : "text-zinc-200"
                          }
                        >
                          {l.text}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : wizardState.currentStep === "channels" ? (
          <ChannelRoutingStep
            channels={channels}
            selectedSourceId={selectedSourceId}
            selectedTargetId={selectedTargetId}
            onSelectSource={selectSource}
            onSelectTarget={selectTarget}
            isBusy={isRunning || isLoading}
            totalClones={history?.total_clones ?? 0}
            workbenchTab={wizardState.workbenchTab}
            onWorkbenchTabChange={(tab) => setWizardState((s) => ({ ...s, workbenchTab: tab }))}
            activeRulesCount={activeRulesCount}
            dripDelaySeconds={dripDelaySeconds}
            onDripDelayChange={setDripDelaySeconds}
            autoSyncActive={Boolean(autoSyncStatus?.is_active)}
            isLoadingAutoSync={isLoadingAutoSync}
            onToggleAutoSync={(enabled) => void toggleAutoSync(enabled)}
            canContinue={canGoToContent}
            onContinue={() => setWizardState((s) => ({ ...s, currentStep: "content" }))}
            onChannelsRefresh={fetchChannels}
          />
        ) : wizardState.currentStep === "content" ? (
          /* ================= STEP 2: FULL-WIDTH MEDIA GALLERY ================= */
          <div className="w-full h-full min-h-0 flex flex-col">
            <MessageSelector
              onBack={() => setWizardState((s) => ({ ...s, currentStep: "channels" }))}
              onNext={() => setWizardState((s) => ({ ...s, currentStep: "review" }))}
            />
          </div>
        ) : (
          /* ================= STEP 3: UNIFIED TECHNICAL DISPATCH SHEET ================= */
          <div className="max-w-3xl mx-auto w-full h-full min-h-0 overflow-y-auto py-2 space-y-4">
            <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden flex flex-col">
              {/* Sheet Header */}
              <div className="px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-border bg-secondary/30 flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-mono text-xs font-semibold text-foreground uppercase tracking-wider">
                    Ficha Técnica de Despacho
                  </h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Confirmación de parámetros de transferencia MTProto
                  </p>
                </div>
                <Badge variant="outline" className="text-[11px] font-mono text-primary border-primary/30 bg-primary/10 shrink-0">
                  Verificado
                </Badge>
              </div>

              {/* Transfer Route Table */}
              <div className="p-3.5 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-4 border-b border-border/70">
                  {/* Origen */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider block">
                      Origen
                    </span>
                    <div className="flex items-center gap-3">
                      {sourceChannel && (
                        <ChatAvatar
                          id={sourceChannel.id}
                          title={sourceChannel.title}
                          accountId={sourceChannel.account_id}
                          className="w-9 h-9 rounded-md shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-foreground block truncate">{sourceChannel?.title}</span>
                        <span className="text-[11px] text-muted-foreground font-mono block">
                          {sourceChannel?.username ? `@${sourceChannel.username}` : `ID: ${sourceChannel?.id}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Destino */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider block">
                      Destino
                    </span>
                    <div className="flex items-center gap-3">
                      {targetChannel && (
                        <ChatAvatar
                          id={targetChannel.id}
                          title={targetChannel.title}
                          accountId={targetChannel.account_id}
                          className="w-9 h-9 rounded-md shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-foreground block truncate">{targetChannel?.title}</span>
                        <span className="text-[11px] text-muted-foreground font-mono block">
                          {targetChannel?.username ? `@${targetChannel.username}` : `ID: ${targetChannel?.id}`}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Technical Parameters Table */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 text-xs font-mono">
                  <div className="p-2.5 rounded-lg bg-secondary/40 border border-border">
                    <span className="text-[11px] text-muted-foreground block uppercase">Alcance</span>
                    <span className="font-semibold text-foreground text-xs mt-0.5 block truncate">
                      {selectedMessageIds.length > 0 ? `${selectedMessageIds.length} seleccionados` : "Canal completo"}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-secondary/40 border border-border">
                    <span className="text-[11px] text-muted-foreground block uppercase">Filtro Idempotente</span>
                    <span className="font-semibold text-emerald-400 text-xs mt-0.5 block">
                      Duplicate Guard Activo
                    </span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-secondary/40 border border-border">
                    <span className="text-[11px] text-muted-foreground block uppercase">Pacing de Envío</span>
                    <span className="font-semibold text-foreground text-xs mt-0.5 block">
                      {dripDelaySeconds > 0 ? `Intervalo ${dripDelaySeconds}s` : "Inmediato (2s)"}
                    </span>
                  </div>
                </div>

                {/* Scheduler Box */}
                <div className="pt-2 border-t border-border/70 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-foreground block">
                      Programación Diferida
                    </span>
                    <span className="text-[11px] text-muted-foreground block">
                      {wizardState.isScheduleEnabled
                        ? "El trabajo se ejecutará en la fecha y hora seleccionada."
                        : "El trabajo comenzará de forma inmediata al hacer clic en Iniciar."}
                    </span>
                  </div>

                  <Switch
                    checked={wizardState.isScheduleEnabled}
                    onCheckedChange={(checked) => {
                      setWizardState((s) => ({ ...s, isScheduleEnabled: checked }));
                      if (checked && !scheduledAt) {
                        setScheduledAt(new Date(Date.now() + 15 * 60000).toISOString());
                      }
                    }}
                    aria-label="Programar migración"
                  />
                </div>

                {wizardState.isScheduleEnabled && (
                  <div className="pt-2">
                    <DateTimePicker
                      value={scheduledAt}
                      onChange={(date) => setScheduledAt(date ? date.toISOString() : null)}
                      placeholder="Definir fecha y hora de ejecución..."
                    />
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="px-3.5 sm:px-5 py-3 bg-secondary/30 border-t border-border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setWizardState((s) => ({ ...s, currentStep: "content" }))}
                  className="h-9 px-4 text-xs font-mono gap-1.5 cursor-pointer justify-center"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Modificar Selección</span>
                  <span className="sm:hidden">Modificar</span>
                </Button>

                <Button
                  type="button"
                  size="default"
                  onClick={handleLaunchMigration}
                  className="h-9 px-6 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>
                    {wizardState.isScheduleEnabled
                      ? "Programar Despacho MTProto"
                      : "Iniciar Proceso de Clonación"}
                  </span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Scheduled Success Modal */}
      {wizardState.scheduledSuccess && (
        <ScheduledSuccessModal
          isOpen={true}
          onClose={() => setWizardState((prev) => ({ ...prev, scheduledSuccess: null }))}
          onViewJobs={() => {
            setWizardState((prev) => ({ ...prev, scheduledSuccess: null }));
            navigate("/jobs");
          }}
          jobId={wizardState.scheduledSuccess.jobId}
          sourceTitle={wizardState.scheduledSuccess.sourceTitle}
          targetTitle={wizardState.scheduledSuccess.targetTitle}
          scheduledAt={wizardState.scheduledSuccess.scheduledAt}
          itemCount={wizardState.scheduledSuccess.itemCount}
        />
      )}
    </div>
  );
};
