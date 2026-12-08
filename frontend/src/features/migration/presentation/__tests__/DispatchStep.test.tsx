import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { DispatchStep, type DispatchStepProps } from "../components/DispatchStep";
import type { Channel } from "../../domain/types";

vi.mock("@/shared/components/ui/chat-avatar", () => ({
  ChatAvatar: ({ title }: { title: string }) => <span data-testid="avatar">{title}</span>,
}));
vi.mock("@/shared/components/ui/date-time-picker", () => ({
  DateTimePicker: ({ value, onChange }: { value: string | null; onChange: (d: Date | null) => void }) => (
    <div>
      <span data-testid="picker-value">{value ?? "none"}</span>
      <button onClick={() => onChange(new Date("2030-05-01T10:00:00.000Z"))}>PICK-DATE</button>
      <button onClick={() => onChange(null)}>CLEAR-DATE</button>
    </div>
  ),
}));

const SOURCE: Channel = { id: 1, title: "La aldea", username: "aldea", can_post: false, account_id: 1, account_name: "Cuenta A", type: "channel" };
const TARGET: Channel = { id: 2, title: "Boleto - valle", username: null, can_post: true, account_id: 1, account_name: "Cuenta A", type: "supergroup" };

const make = (over: Partial<DispatchStepProps> = {}): DispatchStepProps => ({
  source: SOURCE,
  target: TARGET,
  selectedCount: 0,
  dripDelaySeconds: 0,
  activeRulesCount: 0,
  isCrossAccount: false,
  isScheduleEnabled: false,
  onScheduleEnabledChange: vi.fn(),
  scheduledAt: null,
  onScheduledAtChange: vi.fn(),
  onBack: vi.fn(),
  onLaunch: vi.fn(),
  ...over,
});

afterEach(() => vi.useRealTimers());

const summary = () => screen.getByRole("complementary", { name: "Resumen de despacho" });

describe("DispatchStep layout and route", () => {
  it("uses the full width in a 12-column grid, not the old narrow sheet", () => {
    render(<DispatchStep {...make()} />);
    const layout = screen.getByTestId("dispatch-layout");
    expect(layout.className).toContain("lg:grid-cols-12");
    expect(layout.className).not.toContain("max-w-3xl");
  });

  it("shows origin and destination with their details", () => {
    render(<DispatchStep {...make()} />);
    const origin = screen.getByRole("region", { name: "Origen" });
    const dest = screen.getByRole("region", { name: "Destino" });
    expect(within(origin).getByText("@aldea")).toBeInTheDocument();
    expect(within(dest).getByText("ID: 2")).toBeInTheDocument();
    expect(within(dest).getByText("Permiso OK")).toBeInTheDocument();
  });

  it("explains the multi-account bridge only when the accounts differ", () => {
    const { rerender } = render(<DispatchStep {...make()} />);
    expect(screen.queryByText(/Puente multi-cuenta/i)).not.toBeInTheDocument();
    rerender(<DispatchStep {...make({ isCrossAccount: true })} />);
    expect(screen.getByText(/Puente multi-cuenta/i)).toBeInTheDocument();
  });
});

describe("DispatchStep parameters", () => {
  it("shows the whole channel when nothing was selected, or the selected count", () => {
    const { rerender } = render(<DispatchStep {...make()} />);
    expect(screen.getByText("Canal completo")).toBeInTheDocument();
    rerender(<DispatchStep {...make({ selectedCount: 12 })} />);
    expect(screen.getByText("12 seleccionados")).toBeInTheDocument();
  });

  it("always shows the duplicate guard", () => {
    render(<DispatchStep {...make()} />);
    expect(screen.getByText("Duplicate Guard activo")).toBeInTheDocument();
  });

  it("shows pacing and text rules", () => {
    const { rerender } = render(<DispatchStep {...make()} />);
    expect(screen.getAllByText("Inmediato (2s)").length).toBeGreaterThan(0);
    expect(screen.getByText("Sin reglas")).toBeInTheDocument();
    rerender(<DispatchStep {...make({ dripDelaySeconds: 300, activeRulesCount: 3 })} />);
    expect(screen.getAllByText("Goteo 5 min").length).toBeGreaterThan(0);
    expect(screen.getByText("3 activas")).toBeInTheDocument();
  });
});

describe("DispatchStep timing", () => {
  it("offers 'Ahora' and 'Programar' as exclusive choices", () => {
    render(<DispatchStep {...make()} />);
    expect(screen.getByRole("button", { name: /Ahora/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Programar/ })).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("picker-value")).not.toBeInTheDocument();
  });

  it("scheduling enables it and proposes a time 15 minutes ahead when none was set", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2030-01-01T10:00:00.000Z"));
    const props = make();
    render(<DispatchStep {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /Programar/ }));
    expect(props.onScheduleEnabledChange).toHaveBeenCalledWith(true);
    expect(props.onScheduledAtChange).toHaveBeenCalledWith("2030-01-01T10:15:00.000Z");
  });

  it("keeps an existing scheduled time when scheduling again", () => {
    const props = make({ scheduledAt: "2030-02-02T09:00:00.000Z" });
    render(<DispatchStep {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /Programar/ }));
    expect(props.onScheduleEnabledChange).toHaveBeenCalledWith(true);
    expect(props.onScheduledAtChange).not.toHaveBeenCalled();
  });

  it("switching back to 'Ahora' disables the schedule", () => {
    const props = make({ isScheduleEnabled: true, scheduledAt: "2030-02-02T09:00:00.000Z" });
    render(<DispatchStep {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /Ahora/ }));
    expect(props.onScheduleEnabledChange).toHaveBeenCalledWith(false);
  });

  it("shows the date picker when scheduling and forwards the chosen date as ISO", () => {
    const props = make({ isScheduleEnabled: true, scheduledAt: "2030-02-02T09:00:00.000Z" });
    render(<DispatchStep {...props} />);
    expect(screen.getByTestId("picker-value")).toHaveTextContent("2030-02-02T09:00:00.000Z");
    fireEvent.click(screen.getByText("PICK-DATE"));
    expect(props.onScheduledAtChange).toHaveBeenCalledWith("2030-05-01T10:00:00.000Z");
    fireEvent.click(screen.getByText("CLEAR-DATE"));
    expect(props.onScheduledAtChange).toHaveBeenLastCalledWith(null);
  });
});

describe("DispatchStep summary and launch", () => {
  it("launches immediately with the primary action", () => {
    const props = make();
    render(<DispatchStep {...props} />);
    const cta = within(summary()).getByRole("button", { name: /Iniciar Proceso de Clonación/ });
    fireEvent.click(cta);
    expect(props.onLaunch).toHaveBeenCalledTimes(1);
  });

  it("changes the primary action label when scheduling", () => {
    render(<DispatchStep {...make({ isScheduleEnabled: true, scheduledAt: "2030-02-02T09:00:00.000Z" })} />);
    expect(within(summary()).getByRole("button", { name: /Programar Despacho MTProto/ })).toBeEnabled();
  });

  it("blocks scheduling without a date so a cleared date can never start the job right away", () => {
    const props = make({ isScheduleEnabled: true, scheduledAt: null });
    render(<DispatchStep {...props} />);
    const cta = within(summary()).getByRole("button", { name: /Programar Despacho MTProto/ });
    expect(cta).toBeDisabled();
    expect(within(summary()).getByText(/Elegí fecha y hora/)).toBeInTheDocument();
    fireEvent.click(cta);
    expect(props.onLaunch).not.toHaveBeenCalled();
  });

  it("goes back to modify the selection", () => {
    const props = make();
    render(<DispatchStep {...props} />);
    fireEvent.click(within(summary()).getByRole("button", { name: /Modificar selección/ }));
    expect(props.onBack).toHaveBeenCalledTimes(1);
  });

  it("warns, without blocking, when the destination is read-only", () => {
    render(<DispatchStep {...make({ target: { ...TARGET, can_post: false } })} />);
    expect(within(summary()).getByText(/solo lectura/i)).toBeInTheDocument();
    expect(within(summary()).getByRole("button", { name: /Iniciar Proceso de Clonación/ })).toBeEnabled();
  });

  it("recaps the timing in the summary", () => {
    const { rerender } = render(<DispatchStep {...make()} />);
    expect(within(summary()).getByText(/Ejecución inmediata/)).toBeInTheDocument();
    rerender(<DispatchStep {...make({ isScheduleEnabled: true, scheduledAt: "2030-02-02T09:00:00.000Z" })} />);
    expect(within(summary()).getByText(/Programado/)).toBeInTheDocument();
  });
});
