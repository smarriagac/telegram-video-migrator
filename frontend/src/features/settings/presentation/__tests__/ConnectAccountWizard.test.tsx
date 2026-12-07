import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { ConnectAccountWizard } from "../components/ConnectAccountWizard";

const HASH = "0123456789abcdef0123456789abcdef";
const SESSION = "1" + "A".repeat(120);

const setup = (onSubmit = vi.fn().mockResolvedValue(true)) => {
  render(<ConnectAccountWizard onSubmit={onSubmit} suggestedName="Cuenta Principal" />);
  return { onSubmit };
};

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const next = () => fireEvent.click(screen.getByRole("button", { name: /Siguiente/ }));

const completeStep1 = () => {
  type("Telegram API ID", "12345678");
  type("Telegram API Hash", HASH);
  next();
};

beforeEach(() => {
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

describe("ConnectAccountWizard", () => {
  it("shows a 4-step progress list with the first step current", () => {
    setup();
    const steps = within(screen.getByRole("list", { name: /Pasos para vincular/ })).getAllByRole("listitem");
    expect(steps).toHaveLength(4);
    expect(screen.getByRole("button", { name: /Paso 1/ })).toHaveAttribute("aria-current", "step");
  });

  it("explains where to get the API credentials and links to my.telegram.org safely", () => {
    setup();
    const link = screen.getByRole("link", { name: /my\.telegram\.org/ });
    expect(link).toHaveAttribute("href", "https://my.telegram.org/apps");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("blocks Next until API ID and API Hash are valid and explains why", () => {
    setup();
    expect(screen.getByRole("button", { name: /Siguiente/ })).toBeDisabled();
    type("Telegram API ID", "admin@telegramhub.local");
    expect(screen.getByText(/solo números/i)).toBeInTheDocument();
    type("Telegram API ID", "12345678");
    type("Telegram API Hash", "corto");
    expect(screen.getByText(/32 caracteres/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Siguiente/ })).toBeDisabled();
    type("Telegram API Hash", HASH);
    expect(screen.getByRole("button", { name: /Siguiente/ })).toBeEnabled();
  });

  it("disables browser autofill on the credential fields", () => {
    setup();
    expect(screen.getByLabelText("Telegram API ID")).toHaveAttribute("autocomplete", "off");
    expect(screen.getByLabelText("Telegram API Hash")).toHaveAttribute("autocomplete", "new-password");
  });

  it("step 2 shows a ready-to-run script with the typed credentials and copies it", async () => {
    setup();
    completeStep1();
    const script = screen.getByTestId("session-snippet");
    expect(script.textContent).toContain("api_id = 12345678");
    expect(script.textContent).toContain(`api_hash = "${HASH}"`);
    fireEvent.click(screen.getByRole("button", { name: /Copiar script/ }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(script.textContent));
    expect(await screen.findByText(/Copiado/)).toBeInTheDocument();
  });

  it("warns that the account will be unusable without a session but still lets the user continue", () => {
    setup();
    completeStep1();
    expect(screen.getByText(/Sesión pendiente/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Siguiente/ })).toBeEnabled();
  });

  it("goes back keeping what was typed", () => {
    setup();
    completeStep1();
    fireEvent.click(screen.getByRole("button", { name: /Atrás/ }));
    expect(screen.getByLabelText("Telegram API ID")).toHaveValue("12345678");
  });

  it("requires a name in step 3", () => {
    setup();
    completeStep1();
    next();
    type("Etiqueta de la cuenta", "   ");
    expect(screen.getByRole("button", { name: /Siguiente/ })).toBeDisabled();
    type("Etiqueta de la cuenta", "Cuenta Producción");
    expect(screen.getByRole("button", { name: /Siguiente/ })).toBeEnabled();
  });

  it("reviews with the hash masked and submits the final payload", async () => {
    const { onSubmit } = setup();
    completeStep1();
    type("Session string", `  ${SESSION}  `);
    next();
    type("Etiqueta de la cuenta", "Cuenta Producción");
    type("Teléfono (opcional)", "+54 9 11 1234-5678");
    next();
    expect(screen.queryByText(HASH)).not.toBeInTheDocument();
    expect(screen.getByText(/0123.*cdef/)).toBeInTheDocument();
    expect(screen.getByText(/Incluida/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Vincular cuenta/ }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        name: "Cuenta Producción",
        phone: "+54 9 11 1234-5678",
        api_id: "12345678",
        api_hash: HASH,
        session_string: SESSION,
      })
    );
  });

  it("omits the session string from the payload when it was skipped", async () => {
    const { onSubmit } = setup();
    completeStep1();
    next();
    next();
    expect(screen.getByText(/Pendiente/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Vincular cuenta/ }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].session_string).toBeUndefined();
    expect(onSubmit.mock.calls[0][0].name).toBe("Cuenta Principal");
  });

  it("resets to step 1 with empty fields after a successful link", async () => {
    setup();
    completeStep1();
    next();
    next();
    fireEvent.click(screen.getByRole("button", { name: /Vincular cuenta/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Paso 1/ })).toHaveAttribute("aria-current", "step"));
    expect(screen.getByLabelText("Telegram API ID")).toHaveValue("");
  });

  it("stays on the review step with an error when saving fails", async () => {
    setup(vi.fn().mockResolvedValue(false));
    completeStep1();
    next();
    next();
    fireEvent.click(screen.getByRole("button", { name: /Vincular cuenta/ }));
    expect(await screen.findByText(/No se pudo vincular/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Vincular cuenta/ })).toBeEnabled();
  });
});
