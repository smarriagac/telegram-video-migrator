import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { VipAccessDialog, type VipModalState } from "../components/VipAccessDialog";
import { UserVipMembershipsDialog } from "../components/UserVipMembershipsDialog";
import { DeleteMessageDialog } from "../components/DeleteMessageDialog";
import type { Chat } from "../../domain/types";
import type { ManagedChannel, VipMembership } from "@/features/channels/infrastructure/channelApi";

const chat: Chat = { id: 9, title: "Ana", type: "user", unread_count: 0, username: "ana_x" };
const channels: ManagedChannel[] = [
  { id: 1, title: "Canal VIP", can_post: true, type: "channel" },
  { id: 2, title: "Grupo VIP", can_post: true, type: "group" },
];
const vip = (over: Partial<VipModalState> = {}): VipModalState => ({
  isOpen: true,
  channelId: 0,
  durationDays: 30,
  directInvite: false,
  autoSendDm: true,
  feedback: null,
  ...over,
});
const vipProps = () => ({
  modal: vip(),
  chat,
  channels,
  isSubmitting: false,
  onChange: vi.fn(),
  onClose: vi.fn(),
  onConfirm: vi.fn(),
});

describe("VipAccessDialog", () => {
  it("renders nothing visible when there is no modal state", () => {
    render(<VipAccessDialog {...vipProps()} modal={null} />);
    expect(screen.queryByText(/Pase VIP/)).not.toBeInTheDocument();
  });

  it("shows the target chat card with username or id fallback", () => {
    const { rerender } = render(<VipAccessDialog {...vipProps()} />);
    expect(screen.getByText("@ana_x")).toBeInTheDocument();
    rerender(<VipAccessDialog {...vipProps()} chat={{ ...chat, username: undefined }} />);
    expect(screen.getByText("ID: 9")).toBeInTheDocument();
  });

  it("disables confirm until a channel is chosen and then confirms", () => {
    const p = vipProps();
    const { rerender } = render(<VipAccessDialog {...p} />);
    expect(screen.getByRole("button", { name: /Generar y Enviar Enlace/ })).toBeDisabled();
    rerender(<VipAccessDialog {...p} modal={vip({ channelId: 1 })} />);
    const confirm = screen.getByRole("button", { name: /Generar y Enviar Enlace/ });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(p.onConfirm).toHaveBeenCalledTimes(1);
  });

  it("labels the confirm button by assignment method and switches method through the cards", () => {
    const p = vipProps();
    const { rerender } = render(<VipAccessDialog {...p} />);
    fireEvent.click(screen.getByRole("button", { name: /Ingreso Directo/ }));
    expect(p.onChange).toHaveBeenCalledWith({ directInvite: true });
    fireEvent.click(screen.getByRole("button", { name: /Pase VIP \(Recomendado\)/ }));
    expect(p.onChange).toHaveBeenCalledWith({ directInvite: false });
    rerender(<VipAccessDialog {...p} modal={vip({ directInvite: true, channelId: 1 })} />);
    expect(screen.getByRole("button", { name: /Agregar Directamente/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ingreso Directo/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows feedback and locks the footer while submitting", () => {
    render(
      <VipAccessDialog
        {...vipProps()}
        modal={vip({ channelId: 1, feedback: { message: "Enlace enviado", type: "success" } })}
        isSubmitting
      />
    );
    expect(screen.getByText("Enlace enviado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar" })).toBeDisabled();
  });

  it("closes from the footer", () => {
    const p = vipProps();
    render(<VipAccessDialog {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(p.onClose).toHaveBeenCalledTimes(1);
  });
});

describe("UserVipMembershipsDialog", () => {
  const memberships = [
    { id: "a", channel_id: 1, status: "ACTIVE", expires_at: "2030-01-01T00:00:00Z" },
    { id: "b", channel_id: 99, status: "INVITED", expires_at: "2030-01-01T00:00:00Z", invite_link: "https://t.me/+x" },
    { id: "c", channel_id: 2, status: "EXPIRED", expires_at: "2020-01-01T00:00:00Z" },
  ] as VipMembership[];

  it("lists memberships with channel titles, fallbacks and status badges", () => {
    render(
      <UserVipMembershipsDialog open chatTitle="Ana" memberships={memberships} channels={channels} onOpenChange={vi.fn()} />
    );
    expect(screen.getByText("Canales VIP de Ana")).toBeInTheDocument();
    expect(screen.getByText("Canal VIP")).toBeInTheDocument();
    expect(screen.getByText("Canal 99")).toBeInTheDocument();
    expect(screen.getByText("Activo")).toBeInTheDocument();
    expect(screen.getByText("Invitación Enviada")).toBeInTheDocument();
    expect(screen.getByText("EXPIRED")).toBeInTheDocument();
    expect(screen.getByText("https://t.me/+x")).toBeInTheDocument();
  });

  it("closes from the footer", () => {
    const onOpenChange = vi.fn();
    render(
      <UserVipMembershipsDialog open chatTitle="" memberships={[]} channels={channels} onOpenChange={onOpenChange} />
    );
    expect(screen.getByText("Canales VIP de Usuario")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe("DeleteMessageDialog", () => {
  it("confirms and cancels", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<DeleteMessageDialog open onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getByText("¿Eliminar mensaje de Telegram?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Eliminar mensaje/ }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("is hidden when closed", () => {
    render(<DeleteMessageDialog open={false} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByText("¿Eliminar mensaje de Telegram?")).not.toBeInTheDocument();
  });
});
