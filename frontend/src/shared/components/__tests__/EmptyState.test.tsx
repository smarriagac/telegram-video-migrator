import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Inbox } from "lucide-react";
import { EmptyState } from "../EmptyState";

describe("EmptyState", () => {
  it("renders title and description as a status region", () => {
    render(<EmptyState icon={Inbox} title="Nothing here" description="Create your first item." />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(screen.getByText("Create your first item.")).toBeInTheDocument();
  });

  it("renders an action button that fires its handler", () => {
    const onClick = vi.fn();
    render(<EmptyState icon={Inbox} title="Empty" action={{ label: "Add item", onClick }} />);
    fireEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("omits the action when none is given", () => {
    render(<EmptyState icon={Inbox} title="Empty" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
