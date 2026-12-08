import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SettingsTabs } from "../components/SettingsTabs";

describe("SettingsTabs", () => {
  it("renders an accessible tablist with all seven tabs", () => {
    render(<SettingsTabs activeTab="credentials" onChange={vi.fn()} />);
    expect(screen.getByRole("tablist")).toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(7);
  });

  it("marks only the active tab as selected", () => {
    render(<SettingsTabs activeTab="alerts" onChange={vi.fn()} />);
    const selected = screen.getAllByRole("tab").filter((t) => t.getAttribute("aria-selected") === "true");
    expect(selected).toHaveLength(1);
    expect(selected[0]).toHaveTextContent("Alertas");
  });

  it("calls onChange with the tab id when clicked", () => {
    const onChange = vi.fn();
    render(<SettingsTabs activeTab="credentials" onChange={onChange} />);
    fireEvent.click(screen.getByRole("tab", { name: /Backups|Copias de Seguridad/ }));
    expect(onChange).toHaveBeenCalledWith("backups");
  });
});
