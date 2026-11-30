import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { OptionCard } from "../OptionCard";

describe("OptionCard", () => {
  it("exposes selection through aria-pressed", () => {
    const { rerender } = render(<OptionCard selected={false} onClick={vi.fn()}>Direct</OptionCard>);
    expect(screen.getByRole("button", { name: "Direct" })).toHaveAttribute("aria-pressed", "false");
    rerender(<OptionCard selected onClick={vi.fn()}>Direct</OptionCard>);
    expect(screen.getByRole("button", { name: "Direct" })).toHaveAttribute("aria-pressed", "true");
  });

  it("fires onClick and never submits a surrounding form", () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn((e) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <OptionCard selected={false} onClick={onClick}>Pick</OptionCard>
      </form>
    );
    fireEvent.click(screen.getByRole("button", { name: "Pick" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("applies selectedClassName only when selected", () => {
    const { rerender } = render(
      <OptionCard selected={false} selectedClassName="border-sky-500" onClick={vi.fn()}>A</OptionCard>
    );
    expect(screen.getByRole("button")).not.toHaveClass("border-sky-500");
    rerender(<OptionCard selected selectedClassName="border-sky-500" onClick={vi.fn()}>A</OptionCard>);
    expect(screen.getByRole("button")).toHaveClass("border-sky-500");
  });

  it("omits aria-pressed when used as a plain action card", () => {
    render(<OptionCard onClick={vi.fn()}>Preset</OptionCard>);
    expect(screen.getByRole("button", { name: "Preset" })).not.toHaveAttribute("aria-pressed");
  });
});
