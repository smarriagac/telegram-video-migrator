import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MessageComposer } from "../components/MessageComposer";
import { FileAttachmentBanner } from "../components/FileAttachmentBanner";

const props = () => ({
  canPost: true,
  text: "",
  selectedFile: null as File | null,
  isUploading: false,
  onTextChange: vi.fn(),
  onSubmit: vi.fn((e: React.FormEvent) => e.preventDefault()),
  onFileSelected: vi.fn(),
  onOpenIngestion: vi.fn(),
});

describe("MessageComposer", () => {
  it("shows a read-only notice instead of the form when posting is not allowed", () => {
    render(<MessageComposer {...props()} canPost={false} />);
    expect(screen.getByText(/solo lectura/i)).toBeInTheDocument();
    expect(screen.queryByLabelText("Mensaje a enviar")).not.toBeInTheDocument();
  });

  it("reports text changes", () => {
    const p = props();
    render(<MessageComposer {...p} />);
    fireEvent.change(screen.getByLabelText("Mensaje a enviar"), { target: { value: "hola" } });
    expect(p.onTextChange).toHaveBeenCalledWith("hola");
  });

  it("disables send with no text and no file, enables it with text", () => {
    const { rerender } = render(<MessageComposer {...props()} />);
    expect(screen.getByRole("button", { name: /Enviar/ })).toBeDisabled();
    rerender(<MessageComposer {...props()} text="hola" />);
    expect(screen.getByRole("button", { name: /Enviar/ })).toBeEnabled();
  });

  it("submits the form", () => {
    const p = props();
    render(<MessageComposer {...p} text="hola" />);
    fireEvent.click(screen.getByRole("button", { name: /Enviar/ }));
    expect(p.onSubmit).toHaveBeenCalledTimes(1);
  });

  it("switches to Publicar with a file and changes the placeholder", () => {
    const file = new File(["x"], "clip.mp4", { type: "video/mp4" });
    render(<MessageComposer {...props()} selectedFile={file} />);
    expect(screen.getByRole("button", { name: /Publicar/ })).toBeEnabled();
    expect(screen.getByPlaceholderText(/caption al archivo/i)).toBeInTheDocument();
  });

  it("locks the controls while uploading", () => {
    render(<MessageComposer {...props()} text="hola" isUploading />);
    expect(screen.getByLabelText("Mensaje a enviar")).toBeDisabled();
    expect(screen.getByRole("button", { name: /Subiendo/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Adjuntar video, foto o archivo local" })).toBeDisabled();
  });

  it("forwards the chosen file and resets the native input", () => {
    const p = props();
    const { container } = render(<MessageComposer {...p} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["x"], "a.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [file] } });
    expect(p.onFileSelected).toHaveBeenCalledWith(file);
    expect(input.value).toBe("");
  });

  it("opens the ingestion flow", () => {
    const p = props();
    render(<MessageComposer {...p} />);
    fireEvent.click(screen.getByRole("button", { name: /TikTok\/Reels/ }));
    expect(p.onOpenIngestion).toHaveBeenCalledTimes(1);
  });
});

describe("FileAttachmentBanner", () => {
  it("shows name and size and removes the file on request", () => {
    const onRemove = vi.fn();
    const file = new File([new Uint8Array(1024 * 1024)], "clip.mp4", { type: "video/mp4" });
    render(<FileAttachmentBanner file={file} previewUrl={null} onRemove={onRemove} />);
    expect(screen.getByText("clip.mp4")).toBeInTheDocument();
    expect(screen.getByText(/1\.00 MB/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quitar archivo adjunto" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("previews images when a URL is available", () => {
    const file = new File(["x"], "a.png", { type: "image/png" });
    render(<FileAttachmentBanner file={file} previewUrl="blob:x" onRemove={vi.fn()} />);
    expect(screen.getByAltText("Preview")).toHaveAttribute("src", "blob:x");
  });
});
