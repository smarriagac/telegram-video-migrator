import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Checkbox } from "../ui/checkbox";

describe("Checkbox", () => {
  it("is a native checkbox that reports changes and keeps its accessible name", () => {
    const onChange = vi.fn();
    render(<Checkbox aria-label="Select all" checked={false} onChange={onChange} />);
    const box = screen.getByRole("checkbox", { name: "Select all" });
    fireEvent.click(box);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("forwards the disabled attribute", () => {
    render(<Checkbox aria-label="x" disabled checked={false} onChange={vi.fn()} />);
    expect(screen.getByRole("checkbox")).toBeDisabled();
  });
});
