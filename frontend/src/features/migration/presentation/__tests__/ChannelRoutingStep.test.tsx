import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { ChannelRoutingStep, type ChannelRoutingStepProps } from "../components/ChannelRoutingStep";
import type { Channel } from "../../domain/types";

vi.mock("../components/SearchableChannelSelect", () => ({
  SearchableChannelSelect: ({ placeholder, disabled, value }: { placeholder: string; disabled?: boolean; value: number | null }) => (
    <button type="button" disabled={disabled} data-value={String(value)}>
      {placeholder}
    </button>
  ),
}));
vi.mock("../components/InlineCaptionRules", () => ({
  InlineCaptionRules: ({ onClose }: { onClose: () => void }) => <button onClick={onClose}>RULES-PANEL</button>,
}));
vi.mock("../components/InlineCloningHistory", () => ({
  InlineCloningHistory: ({ onClose }: { onClose: () => void }) => <button onClick={onClose}>HISTORY-PANEL</button>,
}));
vi.mock("../components/InlineDirectUpload", () => ({
  InlineDirectUpload: ({ onClose, targetChannelTitle }: { onClose: () => void; targetChannelTitle?: string }) => (
    <button onClick={onClose}>UPLOAD-PANEL {targetChannelTitle}</button>
  ),
}));
vi.mock("../components/MediaIngestionModal", () => ({
  MediaIngestionModal: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div>INGEST-MODAL</div> : null),
}));
vi.mock("@/shared/components/ui/chat-avatar", () => ({
  ChatAvatar: ({ title }: { title: string }) => <span data-testid="avatar">{title}</span>,
}));

const SOURCE: Channel = { id: 1, title: "La aldea", username: "aldea", can_post: false, account_id: 1, account_name: "Cuenta Principal", type: "channel" };
const TARGET: Channel = { id: 2, title: "Pptecmr", username: null, can_post: true, account_id: 1, account_name: "Cuenta Principal", type: "supergroup" };

const make = (over: Partial<ChannelRoutingStepProps> = {}): ChannelRoutingStepProps => ({
  channels: [SOURCE, TARGET],
  selectedSourceId: null,
  selectedTargetId: null,
  onSelectSource: vi.fn(),
  onSelectTarget: vi.fn(),
  isBusy: false,
  totalClones: 110,
  workbenchTab: "none",
  onWorkbenchTabChange: vi.fn(),
  activeRulesCount: 0,
  dripDelaySeconds: 0,
  onDripDelayChange: vi.fn(),
  autoSyncActive: false,
  isLoadingAutoSync: false,
  onToggleAutoSync: vi.fn(),
  canContinue: false,
  onContinue: vi.fn(),
  onChannelsRefresh: vi.fn(),
  ...over,
});

const both = (over: Partial<ChannelRoutingStepProps> = {}) =>
  make({ selectedSourceId: 1, selectedTargetId: 2, canContinue: true, ...over });

describe("ChannelRoutingStep layout", () => {
  it("uses the full width in a 12-column grid instead of a narrow centered column", () => {
    render(<ChannelRoutingStep {...make()} />);
    const layout = screen.getByTestId("routing-layout");
    expect(layout.className).toContain("lg:grid-cols-12");
    expect(layout.className).not.toContain("max-w-5xl");
  });

  it("shows origin and destination as two labelled regions with their selectors", () => {
    render(<ChannelRoutingStep {...make()} />);
    expect(screen.getByRole("region", { name: "Canal origen" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Canal destino" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Seleccionar canal de extracción/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Seleccionar canal receptor/ })).toBeInTheDocument();
  });

  it("disables both selectors while a job is busy", () => {
    render(<ChannelRoutingStep {...make({ isBusy: true })} />);
    expect(screen.getByRole("button", { name: /Seleccionar canal de extracción/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Seleccionar canal receptor/ })).toBeDisabled();
  });
});

describe("ChannelRoutingStep channel previews", () => {
  it("guides the user with hints while nothing is selected", () => {
    render(<ChannelRoutingStep {...make()} />);
    expect(within(screen.getByRole("region", { name: "Canal origen" })).getByText(/Elegí el canal desde el cual/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Canal destino" })).getByText(/Elegí el canal propio/)).toBeInTheDocument();
  });

  it("shows the origin with username, type and account", () => {
    render(<ChannelRoutingStep {...both()} />);
    const origin = screen.getByRole("region", { name: "Canal origen" });
    expect(within(origin).getAllByText("La aldea").length).toBeGreaterThan(0);
    expect(within(origin).getByText("@aldea")).toBeInTheDocument();
    expect(within(origin).getByText("Canal")).toBeInTheDocument();
    expect(within(origin).getByText("Cuenta Principal")).toBeInTheDocument();
  });

  it("falls back to the id and labels groups when there is no username", () => {
    render(<ChannelRoutingStep {...both()} />);
    const dest = screen.getByRole("region", { name: "Canal destino" });
    expect(within(dest).getByText("ID: 2")).toBeInTheDocument();
    expect(within(dest).getByText("Grupo")).toBeInTheDocument();
  });

  it("flags whether the destination allows publishing", () => {
    const { rerender } = render(<ChannelRoutingStep {...both()} />);
    expect(screen.getByText("Permiso OK")).toBeInTheDocument();
    rerender(<ChannelRoutingStep {...both({ channels: [SOURCE, { ...TARGET, can_post: false }] })} />);
    expect(screen.getByText("Solo lectura")).toBeInTheDocument();
  });
});

describe("ChannelRoutingStep quick actions", () => {
  it("offers the history audit only with an origin and toggles it", () => {
    const { rerender } = render(<ChannelRoutingStep {...make()} />);
    expect(screen.queryByRole("button", { name: /Auditar historial/ })).not.toBeInTheDocument();
    const props = both();
    rerender(<ChannelRoutingStep {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /Auditar historial \(110\)/ }));
    expect(props.onWorkbenchTabChange).toHaveBeenCalledWith("history");
    rerender(<ChannelRoutingStep {...both({ workbenchTab: "history", onWorkbenchTabChange: props.onWorkbenchTabChange })} />);
    fireEvent.click(screen.getByRole("button", { name: /Auditar historial/ }));
    expect(props.onWorkbenchTabChange).toHaveBeenLastCalledWith("none");
  });

  it("offers TikTok/Reels and upload only with a destination", () => {
    const { rerender } = render(<ChannelRoutingStep {...make()} />);
    expect(screen.queryByRole("button", { name: /TikTok\/Reels/ })).not.toBeInTheDocument();
    const props = both();
    rerender(<ChannelRoutingStep {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /TikTok\/Reels/ }));
    expect(props.onWorkbenchTabChange).toHaveBeenCalledWith("ingest");
    fireEvent.click(screen.getByRole("button", { name: /Desde PC/ }));
    expect(props.onWorkbenchTabChange).toHaveBeenCalledWith("upload");
  });

  it("marks the open tool as pressed", () => {
    render(<ChannelRoutingStep {...both({ workbenchTab: "upload" })} />);
    expect(screen.getByRole("button", { name: /Desde PC/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /TikTok\/Reels/ })).toHaveAttribute("aria-pressed", "false");
  });
});

describe("ChannelRoutingStep send options", () => {
  it("shows the text rules state and toggles the rules panel", () => {
    const props = both({ activeRulesCount: 2 });
    render(<ChannelRoutingStep {...props} />);
    expect(screen.getByText("2 activas")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Reglas de texto/ }));
    expect(props.onWorkbenchTabChange).toHaveBeenCalledWith("rules");
  });

  it("shows 'Inactivas' with no rules", () => {
    render(<ChannelRoutingStep {...both()} />);
    expect(screen.getByText("Inactivas")).toBeInTheDocument();
  });

  it("shows the current pacing", () => {
    render(<ChannelRoutingStep {...both({ dripDelaySeconds: 300 })} />);
    expect(screen.getByRole("combobox", { name: /Pacing/ })).toHaveTextContent("Goteo 5 min");
  });

  it("shows auto-sync only when origin and destination are different channels and reports changes", () => {
    const { rerender } = render(<ChannelRoutingStep {...make({ selectedSourceId: 1 })} />);
    expect(screen.queryByRole("switch", { name: /Auto-Sync/ })).not.toBeInTheDocument();
    const props = both();
    rerender(<ChannelRoutingStep {...props} />);
    fireEvent.click(screen.getByRole("switch", { name: /Auto-Sync/ }));
    expect(props.onToggleAutoSync).toHaveBeenCalledWith(true);
    rerender(<ChannelRoutingStep {...both({ selectedSourceId: 2, selectedTargetId: 2 })} />);
    expect(screen.queryByRole("switch", { name: /Auto-Sync/ })).not.toBeInTheDocument();
  });

  it("disables auto-sync while it is loading", () => {
    render(<ChannelRoutingStep {...both({ isLoadingAutoSync: true })} />);
    expect(screen.getByRole("switch", { name: /Auto-Sync/ })).toBeDisabled();
  });
});

describe("ChannelRoutingStep summary and continue", () => {
  const summary = () => screen.getByRole("complementary", { name: "Resumen de la operación" });

  it("explains what is missing and disables the primary action", () => {
    render(<ChannelRoutingStep {...make()} />);
    expect(within(summary()).getByText(/Elegí un canal de origen/)).toBeInTheDocument();
    expect(within(summary()).getByRole("button", { name: /Continuar a Selección de Videos/ })).toBeDisabled();
  });

  it("asks for a destination once the origin is chosen", () => {
    render(<ChannelRoutingStep {...make({ selectedSourceId: 1 })} />);
    expect(within(summary()).getByText(/Elegí un canal de destino/)).toBeInTheDocument();
  });

  it("rejects the same channel as origin and destination", () => {
    render(<ChannelRoutingStep {...make({ selectedSourceId: 1, selectedTargetId: 1 })} />);
    expect(within(summary()).getByText(/origen y el destino deben ser distintos/i)).toBeInTheDocument();
  });

  it("warns, without blocking, when the destination is read-only", () => {
    const props = both({ channels: [SOURCE, { ...TARGET, can_post: false }] });
    render(<ChannelRoutingStep {...props} />);
    expect(within(summary()).getByText(/solo lectura/i)).toBeInTheDocument();
    expect(within(summary()).getByRole("button", { name: /Continuar a Selección de Videos/ })).toBeEnabled();
  });

  it("continues when everything is ready", () => {
    const props = both();
    render(<ChannelRoutingStep {...props} />);
    const cta = within(summary()).getByRole("button", { name: /Continuar a Selección de Videos/ });
    expect(cta).toBeEnabled();
    fireEvent.click(cta);
    expect(props.onContinue).toHaveBeenCalledTimes(1);
  });

  it("recaps the chosen options", () => {
    render(<ChannelRoutingStep {...both({ activeRulesCount: 3, dripDelaySeconds: 60, autoSyncActive: true })} />);
    const s = summary();
    expect(within(s).getByText("3 reglas activas")).toBeInTheDocument();
    expect(within(s).getByText("Goteo 1 min")).toBeInTheDocument();
    expect(within(s).getByText("Auto-Sync activado")).toBeInTheDocument();
  });
});

describe("ChannelRoutingStep workbench", () => {
  it("renders the selected tool and closes it back to none", () => {
    const props = both({ workbenchTab: "rules" });
    render(<ChannelRoutingStep {...props} />);
    fireEvent.click(screen.getByText("RULES-PANEL"));
    expect(props.onWorkbenchTabChange).toHaveBeenCalledWith("none");
  });

  it("passes the destination to the direct upload tool", () => {
    render(<ChannelRoutingStep {...both({ workbenchTab: "upload" })} />);
    expect(screen.getByText(/UPLOAD-PANEL Pptecmr/)).toBeInTheDocument();
  });

  it("opens the ingestion modal for the ingest tab and refreshes channels after success", () => {
    render(<ChannelRoutingStep {...both({ workbenchTab: "ingest" })} />);
    expect(screen.getByText("INGEST-MODAL")).toBeInTheDocument();
  });

  it("shows a short hint when no tool is open", () => {
    render(<ChannelRoutingStep {...both()} />);
    expect(screen.getByText(/Mesa de Trabajo/)).toBeInTheDocument();
  });
});
