import React, { useEffect, useState } from "react";
import {
  Hash,
  Copy,
  Send,
  FileEdit,
  Search,
  RefreshCw,
  Check,
  Loader2,
  Sparkles,
  AlertCircle,
  PlusCircle,
  AlignLeft,
  FolderTree,
  Cloud,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/components/ui/dialog";
import { Button } from "@/shared/components/ui/button";
import { Badge } from "@/shared/components/ui/badge";
import { Textarea } from "@/shared/components/ui/textarea";
import { Input } from "@/shared/components/ui/input";
import { Switch } from "@/shared/components/ui/switch";
import { ChatHashtagInfo } from "../../domain/types";
import { chatApi } from "../../infrastructure/chatApi";

export type DirectoryLayoutStyle = "popularity" | "alphabetical" | "compact";

interface HashtagDirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  chatId: number;
  chatTitle: string;
  accountId?: number | null;
  targetMessageId?: number | null;
  onPublish: (text: string) => Promise<void>;
  onEditMessage?: (messageId: number, text: string) => Promise<void>;
  onLoadDraft?: (text: string) => void;
  onSelectHashtag?: (tag: string) => void;
}

interface UiState {
  isLoading: boolean;
  isPublishing: boolean;
  scanLimit: number;
  filterText: string;
  hashtags: ChatHashtagInfo[];
  scannedCount: number;
  customMessage: string;
  layoutStyle: DirectoryLayoutStyle;
  showCounts: boolean;
  copied: boolean;
  error: string | null;
}

export const buildDirectoryMessage = (
  tags: ChatHashtagInfo[],
  selected: string[],
  title: string,
  style: DirectoryLayoutStyle = "popularity",
  showCounts: boolean = true
): string => {
  const activeTags = tags.filter((h) => selected.includes(h.tag));
  if (activeTags.length === 0) {
    return `📌 **ÍNDICE DE CONTENIDO - ${title}**\n\n(No hay etiquetas seleccionadas)`;
  }

  const header = [
    `📌 **ÍNDICE DE ETIQUETAS Y CONTENIDO**`,
    `Canal: **${title}**`,
    `Toca cualquier etiqueta para filtrar y navegar las publicaciones:\n`,
  ];

  if (style === "compact") {
    const tagList = activeTags.map((h) =>
      showCounts ? `${h.tag} (${h.count})` : h.tag
    );
    const body = tagList.join("  •  ");
    return [
      ...header,
      body,
      `\n💡 *Tip: Puedes presionar en cualquier hashtag dentro de este mensaje para buscar automáticamente.*`,
    ].join("\n");
  }

  if (style === "alphabetical") {
    const sortedAlpha = [...activeTags].sort((a, b) =>
      a.tag.replace(/^#/, "").localeCompare(b.tag.replace(/^#/, ""), "es", { sensitivity: "base" })
    );

    const groups: Record<string, ChatHashtagInfo[]> = {};
    for (const h of sortedAlpha) {
      const firstChar = h.tag.replace(/^#/, "").charAt(0).toUpperCase() || "#";
      const letter = /^[A-ZÑÁÉÍÓÚÜ]$/.test(firstChar) ? firstChar : "#";
      if (!groups[letter]) groups[letter] = [];
      groups[letter].push(h);
    }

    const lines: string[] = [...header];
    for (const [letter, groupTags] of Object.entries(groups)) {
      lines.push(`📁 **${letter}**`);
      for (const h of groupTags) {
        const countStr = showCounts
          ? ` — (${h.count} ${h.count === 1 ? "publicación" : "publicaciones"})`
          : "";
        lines.push(`  ▫️ ${h.tag}${countStr}`);
      }
      lines.push("");
    }
    lines.push(`💡 *Tip: Puedes presionar en cualquier hashtag dentro de este mensaje para buscar automáticamente.*`);
    return lines.join("\n");
  }

  // Default: popularity
  const sortedPopular = [...activeTags].sort((a, b) => b.count - a.count);
  const lines = [...header];
  for (const h of sortedPopular) {
    const countStr = showCounts
      ? ` — (${h.count} ${h.count === 1 ? "publicación" : "publicaciones"})`
      : "";
    lines.push(`🔹 ${h.tag}${countStr}`);
  }
  lines.push(`\n💡 *Tip: Puedes presionar en cualquier hashtag dentro de este mensaje para buscar automáticamente.*`);
  return lines.join("\n");
};

const DEPTH_PRESETS = [
  { label: "Todo el canal", value: 0 },
  { label: "500", value: 500 },
  { label: "1k", value: 1000 },
  { label: "2.5k", value: 2500 },
  { label: "5k", value: 5000 },
  { label: "10k", value: 10000 },
];

export const HashtagDirectoryModal: React.FC<HashtagDirectoryModalProps> = ({
  isOpen,
  onClose,
  chatId,
  chatTitle,
  accountId,
  targetMessageId,
  onPublish,
  onEditMessage,
  onLoadDraft,
  onSelectHashtag,
}) => {
  // Constraint: Maximum 2 useState hooks
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [uiState, setUiState] = useState<UiState>({
    isLoading: false,
    isPublishing: false,
    scanLimit: 0,
    filterText: "",
    hashtags: [],
    scannedCount: 0,
    customMessage: "",
    layoutStyle: "popularity",
    showCounts: true,
    copied: false,
    error: null,
  });

  const loadHashtags = async (limit: number = uiState.scanLimit) => {
    if (!isOpen || !chatId) return;
    setUiState((prev) => ({ ...prev, isLoading: true, error: null, scanLimit: limit }));
    try {
      const res = await chatApi.fetchChatHashtags(chatId, limit, accountId);
      const allTagNames = (res.hashtags || []).map((h) => h.tag);
      setSelectedTags(allTagNames);
      setUiState((prev) => ({
        ...prev,
        isLoading: false,
        scanLimit: limit,
        hashtags: res.hashtags || [],
        scannedCount: res.scanned_messages || 0,
        customMessage: buildDirectoryMessage(
          res.hashtags || [],
          allTagNames,
          chatTitle,
          prev.layoutStyle,
          prev.showCounts
        ),
      }));
    } catch (err: any) {
      setUiState((prev) => ({
        ...prev,
        isLoading: false,
        error: err.message || "Error al escanear los hashtags del historial.",
      }));
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadHashtags(uiState.scanLimit);
    }
  }, [isOpen, chatId, accountId]);

  const handleToggleTag = (tag: string) => {
    const isSelected = selectedTags.includes(tag);
    const updated = isSelected ? selectedTags.filter((t) => t !== tag) : [...selectedTags, tag];
    setSelectedTags(updated);
    setUiState((prev) => ({
      ...prev,
      customMessage: buildDirectoryMessage(
        prev.hashtags,
        updated,
        chatTitle,
        prev.layoutStyle,
        prev.showCounts
      ),
    }));
  };

  const handleSelectAll = (select: boolean) => {
    const updated = select ? uiState.hashtags.map((h) => h.tag) : [];
    setSelectedTags(updated);
    setUiState((prev) => ({
      ...prev,
      customMessage: buildDirectoryMessage(
        prev.hashtags,
        updated,
        chatTitle,
        prev.layoutStyle,
        prev.showCounts
      ),
    }));
  };

  const handleStyleChange = (style: DirectoryLayoutStyle) => {
    setUiState((prev) => ({
      ...prev,
      layoutStyle: style,
      customMessage: buildDirectoryMessage(
        prev.hashtags,
        selectedTags,
        chatTitle,
        style,
        prev.showCounts
      ),
    }));
  };

  const handleToggleCounts = (show: boolean) => {
    setUiState((prev) => ({
      ...prev,
      showCounts: show,
      customMessage: buildDirectoryMessage(
        prev.hashtags,
        selectedTags,
        chatTitle,
        prev.layoutStyle,
        show
      ),
    }));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(uiState.customMessage);
      setUiState((prev) => ({ ...prev, copied: true }));
      setTimeout(() => setUiState((prev) => ({ ...prev, copied: false })), 2000);
    } catch {
      // fallback
    }
  };

  const handleLoadDraft = () => {
    if (onLoadDraft) {
      onLoadDraft(uiState.customMessage);
    }
    onClose();
  };

  const handlePublish = async () => {
    if (!uiState.customMessage.trim()) return;
    setUiState((prev) => ({ ...prev, isPublishing: true, error: null }));
    try {
      await onPublish(uiState.customMessage);
      setUiState((prev) => ({ ...prev, isPublishing: false }));
      onClose();
    } catch (err: any) {
      setUiState((prev) => ({
        ...prev,
        isPublishing: false,
        error: err.message || "Error al publicar mensaje en el canal.",
      }));
    }
  };

  const handleUpdate = async () => {
    if (!uiState.customMessage.trim() || !targetMessageId) return;
    setUiState((prev) => ({ ...prev, isPublishing: true, error: null }));
    try {
      if (onEditMessage) {
        await onEditMessage(targetMessageId, uiState.customMessage);
      }
      setUiState((prev) => ({ ...prev, isPublishing: false }));
      onClose();
    } catch (err: any) {
      setUiState((prev) => ({
        ...prev,
        isPublishing: false,
        error: err.message || "Error al actualizar el mensaje en el canal.",
      }));
    }
  };

  const handleScanMore = () => {
    const nextLimit = Math.min(uiState.scanLimit + 1000, 10000);
    loadHashtags(nextLimit);
  };

  const filteredHashtags = uiState.hashtags.filter((h) =>
    h.tag.toLowerCase().includes(uiState.filterText.toLowerCase())
  );

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-2xl bg-slate-900 border-slate-800 text-slate-100 max-h-[88dvh] flex flex-col p-4 sm:p-6 shadow-2xl">
        <DialogHeader className="pb-3 border-b border-slate-800 pr-10 sm:pr-12">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 bg-pink-500/10 text-pink-400 rounded-lg border border-pink-500/20">
                <Hash className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-white flex items-center gap-2">
                  {targetMessageId ? "Actualizar Índice de Hashtags" : "Generador de Índice por Hashtags"}
                  {targetMessageId ? (
                    <Badge variant="outline" className="text-xs bg-pink-500/15 text-pink-300 border-pink-500/30 font-mono">
                      Editando mensaje #{targetMessageId}
                    </Badge>
                  ) : (
                    <Sparkles className="w-4 h-4 text-amber-400" />
                  )}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-400">
                  {targetMessageId
                    ? `Re-escanea ${chatTitle} y actualiza el mensaje #${targetMessageId} existente sin duplicar publicaciones.`
                    : `Escanea el historial de ${chatTitle} y crea un mensaje directorio interactivo para navegar.`}
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handleScanMore}
                disabled={uiState.isLoading || uiState.scanLimit >= 10000}
                className="border-pink-500/40 hover:bg-pink-500/10 text-pink-300 text-xs h-8"
                title="Escanear 1.000 mensajes más hacia atrás en el historial"
              >
                <PlusCircle className="w-3.5 h-3.5 mr-1" />
                +1.000 msgs
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => loadHashtags(uiState.scanLimit)}
                disabled={uiState.isLoading}
                className="border-slate-700 hover:bg-slate-800 text-xs h-8 text-slate-300"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${uiState.isLoading ? "animate-spin" : ""}`} />
                Re-escanear
              </Button>
            </div>
          </div>

          {/* Depth Preset Chips */}
          <div className="flex items-center gap-1.5 pt-2 flex-wrap text-xs">
            <span className="text-[11px] font-medium text-slate-400 mr-1">Profundidad del historial:</span>
            {DEPTH_PRESETS.map((preset) => (
              <Button
                key={preset.value}
                type="button"
                variant={uiState.scanLimit === preset.value ? "default" : "outline"}
                size="sm"
                disabled={uiState.isLoading}
                onClick={() => loadHashtags(preset.value)}
                className={`h-6 px-2.5 rounded-full text-[11px] font-mono transition-all ${
                  uiState.scanLimit === preset.value
                    ? "bg-pink-600 hover:bg-pink-500 text-white font-bold shadow-xs scale-105 border-pink-400"
                    : "bg-slate-800/80 hover:bg-slate-700 text-slate-300 border-slate-700/60"
                }`}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </DialogHeader>

        {uiState.error && (
          <div className="p-3 my-2 bg-red-950/40 border border-red-500/30 rounded-lg flex items-center gap-2.5 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{uiState.error}</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-4 py-3 pr-1">
          {uiState.isLoading ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-3">
              <Loader2 className="w-8 h-8 text-pink-500 animate-spin" />
              <p className="text-sm text-slate-300 font-medium">
                {uiState.scanLimit === 0
                  ? "Escaneando todo el historial del canal..."
                  : `Escaneando los últimos ${uiState.scanLimit.toLocaleString()} mensajes del canal...`}
              </p>
              <p className="text-xs text-slate-500">
                Extrayendo etiquetas de texto, subtítulos y metadatos MTProto
              </p>
            </div>
          ) : uiState.hashtags.length === 0 ? (
            <div className="text-center py-10 border border-dashed border-slate-800 rounded-lg space-y-2">
              <Hash className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-300">
                No se encontraron #hashtags en los {uiState.scannedCount} mensajes analizados
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Probá seleccionando una profundidad mayor arriba (ej. 2.5k o 5k mensajes) para buscar en publicaciones más antiguas del canal.
              </p>
              <div className="pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => loadHashtags(Math.max(uiState.scanLimit * 2, 2500))}
                  className="text-xs text-pink-300 border-pink-500/30 hover:bg-pink-500/10"
                >
                  Escanear historial más profundo (2.500 msgs)
                </Button>
              </div>
            </div>
          ) : (
            <>
              {/* Stats & Tag Selection Header */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>
                    Encontrados <strong className="text-pink-400 font-bold">{uiState.hashtags.length}</strong> hashtags únicos en{" "}
                    <strong className="text-white">{uiState.scannedCount}</strong> mensajes analizados:
                  </span>
                  <div className="flex items-center space-x-1">
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() => handleSelectAll(true)}
                      className="h-auto p-0 text-xs text-pink-400 hover:text-pink-300 font-semibold"
                    >
                      Todos
                    </Button>
                    <span className="text-slate-600">•</span>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() => handleSelectAll(false)}
                      className="h-auto p-0 text-xs text-slate-400 hover:text-slate-200"
                    >
                      Ninguno
                    </Button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-500" />
                    <Input
                      placeholder="Filtrar etiquetas..."
                      value={uiState.filterText}
                      onChange={(e) => setUiState((prev) => ({ ...prev, filterText: e.target.value }))}
                      className="pl-8 h-8 text-xs bg-slate-950/60 border-slate-800 text-slate-200"
                    />
                  </div>
                </div>

                {/* Tag Pills */}
                <div className="flex flex-wrap gap-1.5 p-3 max-h-40 overflow-y-auto bg-slate-950/40 border border-slate-800/80 rounded-lg">
                  {filteredHashtags.map((h) => {
                    const isSelected = selectedTags.includes(h.tag);
                    return (
                      <div
                        key={h.tag}
                        className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors border ${
                          isSelected
                            ? "bg-pink-500/20 text-pink-300 border-pink-500/40 hover:bg-pink-500/30"
                            : "bg-slate-800/60 text-slate-400 border-slate-700/60 hover:border-slate-600"
                        }`}
                        onClick={() => handleToggleTag(h.tag)}
                      >
                        <span>{h.tag}</span>
                        <Badge
                          variant="secondary"
                          className="px-1 py-0 text-[10px] h-4 bg-slate-800 text-slate-300 border-none group-hover:bg-slate-700"
                        >
                          {h.count}
                        </Badge>
                        {onSelectHashtag && (
                          <Button variant="ghost"
                            type="button"
                            title={`Navegar a ${h.tag} en el chat`}
                            aria-label={`Navegar a ${h.tag} en el chat`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectHashtag(h.tag);
                              onClose();
                            }}
                            className="h-auto hover:bg-transparent p-0.5 hover:text-white rounded hover:bg-pink-500/30 text-pink-400"
                          >
                            <Search className="w-3 h-3" />
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Message Editor */}
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <span>Mensaje Índice Generado:</span>
                    <span className="text-[11px] font-normal text-slate-500">
                      ({selectedTags.length} de {uiState.hashtags.length} seleccionados)
                    </span>
                  </label>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    {/* Style Selector Chips */}
                    <div className="flex items-center bg-slate-950/80 border border-slate-800 rounded-lg p-0.5">
                      <Button
                        type="button"
                        variant={uiState.layoutStyle === "popularity" ? "default" : "ghost"}
                        size="sm"
                        onClick={() => handleStyleChange("popularity")}
                        className={`h-6 px-2 text-[11px] rounded-md transition-all ${
                          uiState.layoutStyle === "popularity"
                            ? "bg-pink-600 hover:bg-pink-500 text-white font-semibold shadow-xs"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                        title="Ordenar de mayor a menor frecuencia"
                      >
                        <AlignLeft className="w-3 h-3 mr-1" />
                        Popularidad
                      </Button>
                      <Button
                        type="button"
                        variant={uiState.layoutStyle === "alphabetical" ? "default" : "ghost"}
                        size="sm"
                        onClick={() => handleStyleChange("alphabetical")}
                        className={`h-6 px-2 text-[11px] rounded-md transition-all ${
                          uiState.layoutStyle === "alphabetical"
                            ? "bg-pink-600 hover:bg-pink-500 text-white font-semibold shadow-xs"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                        title="Agrupar alfabéticamente por letra inicial"
                      >
                        <FolderTree className="w-3 h-3 mr-1" />
                        A-Z
                      </Button>
                      <Button
                        type="button"
                        variant={uiState.layoutStyle === "compact" ? "default" : "ghost"}
                        size="sm"
                        onClick={() => handleStyleChange("compact")}
                        className={`h-6 px-2 text-[11px] rounded-md transition-all ${
                          uiState.layoutStyle === "compact"
                            ? "bg-pink-600 hover:bg-pink-500 text-white font-semibold shadow-xs"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                        title="Diseño ultra-compacto tipo nube de etiquetas"
                      >
                        <Cloud className="w-3 h-3 mr-1" />
                        Nube Compacta
                      </Button>
                    </div>

                    {/* Counts Switch */}
                    <div className="flex items-center gap-1.5 pl-2 border-l border-slate-800">
                      <Switch
                        id="toggle-counts"
                        checked={uiState.showCounts}
                        onCheckedChange={handleToggleCounts}
                      />
                      <label
                        htmlFor="toggle-counts"
                        className="text-[11px] font-medium text-slate-400 cursor-pointer select-none"
                      >
                        Cantidades
                      </label>
                    </div>
                  </div>
                </div>

                <Textarea
                  value={uiState.customMessage}
                  onChange={(e) => setUiState((prev) => ({ ...prev, customMessage: e.target.value }))}
                  rows={7}
                  className="font-mono text-xs bg-slate-950/80 border-slate-800 text-slate-200 focus-visible:border-pink-500 focus-visible:ring-pink-500/30 leading-relaxed"
                  placeholder="El índice generado aparecerá aquí..."
                />
              </div>
            </>
          )}
        </div>

        <DialogFooter className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopy}
              disabled={uiState.isLoading || !uiState.customMessage}
              className="border-slate-700 hover:bg-slate-800 text-xs text-slate-300"
            >
              {uiState.copied ? (
                <>
                  <Check className="w-3.5 h-3.5 mr-1.5 text-emerald-400" />
                  Copiado!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 mr-1.5" />
                  Copiar
                </>
              )}
            </Button>

            {onLoadDraft && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleLoadDraft}
                disabled={uiState.isLoading || !uiState.customMessage}
                className="border-slate-700 hover:bg-slate-800 text-xs text-slate-300"
              >
                <FileEdit className="w-3.5 h-3.5 mr-1.5 text-blue-400" />
                Cargar en Borrador
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="text-xs text-slate-400 hover:text-slate-200"
            >
              Cerrar
            </Button>

            {targetMessageId ? (
              <Button
                type="button"
                size="sm"
                onClick={handleUpdate}
                disabled={uiState.isLoading || uiState.isPublishing || !uiState.customMessage.trim()}
                className="bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold px-4 shadow-lg shadow-pink-600/20"
              >
                {uiState.isPublishing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Actualizando...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                    Actualizar Mensaje en Canal
                  </>
                )}
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={handlePublish}
                disabled={uiState.isLoading || uiState.isPublishing || !uiState.customMessage.trim()}
                className="bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold px-4 shadow-lg shadow-pink-600/20"
              >
                {uiState.isPublishing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Publicando...
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5 mr-1.5" />
                    Publicar en Canal
                  </>
                )}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
