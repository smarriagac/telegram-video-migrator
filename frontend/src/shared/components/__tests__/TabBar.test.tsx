import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Sparkles, Clock } from "lucide-react";
import { TabBar } from "../TabBar";

const TABS = [
  { id: "a", icon: Sparkles, label: "Alpha long", shortLabel: "Alpha" },
  { id: "b", icon: Clock, label: "Beta" },
] as const;

describe("TabBar", () => {
  it("renders a labelled tablist with one tab per entry", () => {
    render(<TabBar tabs={TABS} activeTab="a" onChange={vi.fn()} ariaLabel="Sections" />);
    expect(screen.getByRole("tablist", { name: "Sections" })).toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(2);
  });

  it("selects only the active tab and reports clicks by id", () => {
    const onChange = vi.fn();
    render(<TabBar tabs={TABS} activeTab="b" onChange={onChange} ariaLabel="Sections" />);
    expect(screen.getByRole("tab", { name: "Beta" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: /Alpha/ }));
    expect(onChange).toHaveBeenCalledWith("a");
  });

  it("applies tabClassName to every tab", () => {
    render(<TabBar tabs={TABS} activeTab="a" onChange={vi.fn()} ariaLabel="Sections" tabClassName="flex-1" />);
    screen.getAllByRole("tab").forEach((t) => expect(t).toHaveClass("flex-1"));
  });
});
