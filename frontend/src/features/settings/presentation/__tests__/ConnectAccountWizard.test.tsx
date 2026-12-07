import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { ConnectAccountWizard } from "../components/ConnectAccountWizard";
import { TelegramLoginError, type PhoneLoginApi } from "@/features/auth/domain/telegramLogin";

const HASH = "0123456789abcdef0123456789abcdef";
const SESSION = "1" + "A".repeat(120);
const PHONE = "+54 9 11 1234-5678";

const makeApi = (over: Partial<PhoneLoginApi> = {}): PhoneLoginApi => ({
  start: vi.fn().mockResolvedValue({ login_id: "login-1", expires_in: 600 }),
  submitCode: vi.fn().mockResolvedValue({ status: "authorized" }),
  submitPassword: vi.fn().mockResolvedValue({ status: "authorized" }),
  cancel: vi.fn().mockResolvedValue(undefined),
  ...over,
});

const setup = (api = makeApi(), onSubmit = vi.fn().mockResolvedValue(true)) => {
  const utils = render(<ConnectAccountWizard onSubmit={onSubmit} phoneLoginApi={api} suggestedName="Cuenta Principal" />);
  return { api, onSubmit, ...utils };
};

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const next = () => fireEvent.click(screen.getByRole("button", { name: /Siguiente/ }));
const currentStep = () => screen.getByRole("button", { current: "step" });

const completeStep1 = () => {
  type("Telegram API ID", "12345678");
  type("Telegram API Hash", HASH);
  next();
};
const completeStep2 = (phone = PHONE) => {
  type("Etiqueta de la cuenta", "Cuenta Producción");
  type("Teléfono (opcional)", phone);
  next();
};
const goToSession = () => {
  completeStep1();
  completeStep2();
};
const requestCode = async () => {
  fireEvent.click(screen.getByRole("button", { name: /Enviar código/ }));
  await screen.findByLabelText("Código de Telegram");
};

const linkWithoutSession = () => {
  fireEvent.click(screen.getByRole("button", { name: /Vincular cuenta/ }));
  fireEvent.click(screen.getByRole("button", { name: /Vincular sin sesión/ }));
};
const verifyCode = async () => {
  type("Código de Telegram", "12345");
  fireEvent.click(screen.getByRole("button", { name: /Verificar código/ }));
};

beforeEach(() => {
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

describe("ConnectAccountWizard: structure and step 1", () => {
  it("shows a 4-step progress list: API, identity, session, review", () => {
    setup();
    const steps = within(screen.getByRole("list", { name: /Pasos para vincular/ })).getAllByRole("listitem");
    expect(steps).toHaveLength(4);
    expect(screen.getByRole("button", { name: /Paso 2: Identificación/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Paso 3: Sesión/ })).toBeDisabled();
    expect(currentStep()).toHaveAccessibleName(/Paso 1/);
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
});

describe("ConnectAccountWizard: step 2 identity", () => {
  it("requires a name and keeps the phone optional", () => {
    setup();
    completeStep1();
    type("Etiqueta de la cuenta", "   ");
    expect(screen.getByRole("button", { name: /Siguiente/ })).toBeDisabled();
    type("Etiqueta de la cuenta", "Cuenta Producción");
    expect(screen.getByRole("button", { name: /Siguiente/ })).toBeEnabled();
  });

  it("goes back keeping what was typed", () => {
    setup();
    completeStep1();
    fireEvent.click(screen.getByRole("button", { name: /Atrás/ }));
    expect(screen.getByLabelText("Telegram API ID")).toHaveValue("12345678");
  });
});

describe("ConnectAccountWizard: step 3 phone login", () => {
  it("defaults to the phone method and prefills the phone typed in step 2", () => {
    setup();
    goToSession();
    expect(screen.getByRole("button", { name: /Con mi teléfono/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Teléfono para el código")).toHaveValue(PHONE);
  });

  it("blocks sending the code until the phone is in international format", () => {
    setup();
    completeStep1();
    completeStep2("");
    expect(screen.getByRole("button", { name: /Enviar código/ })).toBeDisabled();
    type("Teléfono para el código", "5491112345678");
    expect(screen.getByText(/formato internacional/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Enviar código/ })).toBeDisabled();
    type("Teléfono para el código", "+5491112345678");
    expect(screen.getByRole("button", { name: /Enviar código/ })).toBeEnabled();
  });

  it("asks the server for the code with the API credentials and the phone", async () => {
    const { api } = setup();
    goToSession();
    await requestCode();
    expect(api.start).toHaveBeenCalledWith({ api_id: "12345678", api_hash: HASH, phone: PHONE });
    expect(screen.getByText(/Te enviamos un código/i)).toBeInTheDocument();
  });

  it("verifies the code and shows the session as verified", async () => {
    const { api } = setup();
    goToSession();
    await requestCode();
    type("Código de Telegram", "12345");
    fireEvent.click(screen.getByRole("button", { name: /Verificar código/ }));
    expect(await screen.findByText(/Sesión verificada/i)).toBeInTheDocument();
    expect(api.submitCode).toHaveBeenCalledWith("login-1", "12345");
  });

  it("asks for the two-step verification password when the account has one", async () => {
    const api = makeApi({ submitCode: vi.fn().mockResolvedValue({ status: "password_required" }) });
    setup(api);
    goToSession();
    await requestCode();
    type("Código de Telegram", "12345");
    fireEvent.click(screen.getByRole("button", { name: /Verificar código/ }));
    const pw = await screen.findByLabelText("Contraseña de verificación en dos pasos");
    expect(pw).toHaveAttribute("type", "password");
    expect(pw).toHaveAttribute("autocomplete", "off");
    fireEvent.change(pw, { target: { value: "s3cret" } });
    fireEvent.click(screen.getByRole("button", { name: /Verificar contraseña/ }));
    expect(await screen.findByText(/Sesión verificada/i)).toBeInTheDocument();
    expect(api.submitPassword).toHaveBeenCalledWith("login-1", "s3cret");
  });

  it("shows how many attempts are left after a wrong code and lets the user retry", async () => {
    const api = makeApi({
      submitCode: vi.fn().mockRejectedValue(new TelegramLoginError("El código es incorrecto. Te quedan 3 intentos.", "invalid_code", { attemptsLeft: 3 })),
    });
    setup(api);
    goToSession();
    await requestCode();
    type("Código de Telegram", "00000");
    fireEvent.click(screen.getByRole("button", { name: /Verificar código/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Te quedan 3 intentos/);
    expect(screen.getByLabelText("Código de Telegram")).toBeInTheDocument();
  });

  it("returns to the phone form with the reason when the code expired or attempts ran out", async () => {
    const api = makeApi({
      submitCode: vi.fn().mockRejectedValue(new TelegramLoginError("El código venció. Pedí uno nuevo.", "code_expired")),
    });
    setup(api);
    goToSession();
    await requestCode();
    type("Código de Telegram", "12345");
    fireEvent.click(screen.getByRole("button", { name: /Verificar código/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/El código venció/);
    expect(screen.getByRole("button", { name: /Enviar código/ })).toBeInTheDocument();
  });

  it("shows server errors when the code cannot be requested", async () => {
    const api = makeApi({
      start: vi.fn().mockRejectedValue(new TelegramLoginError("Telegram no aceptó ese número de teléfono.", "invalid_input")),
    });
    setup(api);
    goToSession();
    fireEvent.click(screen.getByRole("button", { name: /Enviar código/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/no aceptó ese número/);
    expect(screen.queryByLabelText("Código de Telegram")).not.toBeInTheDocument();
  });

  it("lets the user change the number, discarding the pending login on the server", async () => {
    const { api } = setup();
    goToSession();
    await requestCode();
    fireEvent.click(screen.getByRole("button", { name: /Cambiar número/ }));
    expect(api.cancel).toHaveBeenCalledWith("login-1");
    expect(screen.getByRole("button", { name: /Enviar código/ })).toBeInTheDocument();
  });

  it("discards the pending login if the API credentials change afterwards", async () => {
    const { api } = setup();
    goToSession();
    await requestCode();
    fireEvent.click(screen.getByRole("button", { name: /Paso 1/ }));
    type("Telegram API ID", "87654321");
    expect(api.cancel).toHaveBeenCalledWith("login-1");
  });

  it("discards the pending login when the wizard is closed", async () => {
    const { api, unmount } = setup();
    goToSession();
    await requestCode();
    unmount();
    expect(api.cancel).toHaveBeenCalledWith("login-1");
  });

  it("disables the buttons while a request is in flight", async () => {
    let resolve!: (v: { login_id: string; expires_in: number }) => void;
    const api = makeApi({ start: vi.fn().mockReturnValue(new Promise((r) => (resolve = r))) });
    setup(api);
    goToSession();
    fireEvent.click(screen.getByRole("button", { name: /Enviar código/ }));
    expect(screen.getByRole("button", { name: /Enviando/ })).toBeDisabled();
    resolve({ login_id: "login-1", expires_in: 600 });
    await screen.findByLabelText("Código de Telegram");
  });
});

describe("ConnectAccountWizard: step 3 advanced method", () => {
  const useScript = () => fireEvent.click(screen.getByRole("button", { name: /Ya tengo una session string/ }));

  it("shows a ready-to-run script with the typed credentials and copies it", async () => {
    setup();
    goToSession();
    useScript();
    const script = screen.getByTestId("session-snippet");
    expect(script.textContent).toContain("api_id = 12345678");
    expect(script.textContent).toContain(`api_hash = "${HASH}"`);
    fireEvent.click(screen.getByRole("button", { name: /Copiar script/ }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(script.textContent));
    expect(await screen.findByText(/Copiado/)).toBeInTheDocument();
  });

  it("warns that the account is unusable without a session but still lets the user continue", () => {
    setup();
    goToSession();
    expect(screen.getByText(/Sesión pendiente/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Siguiente/ })).toBeEnabled();
  });
});

describe("ConnectAccountWizard: review and submit", () => {
  it("links with login_id and no session when the phone login succeeded, hash masked", async () => {
    const { onSubmit } = setup();
    goToSession();
    await requestCode();
    type("Código de Telegram", "12345");
    fireEvent.click(screen.getByRole("button", { name: /Verificar código/ }));
    await screen.findByText(/Sesión verificada/i);
    next();
    expect(screen.queryByText(HASH)).not.toBeInTheDocument();
    expect(screen.getByText(/0123.*cdef/)).toBeInTheDocument();
    expect(screen.getByText(/Verificada con tu teléfono/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Vincular cuenta/ }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        name: "Cuenta Producción",
        phone: PHONE,
        api_id: "12345678",
        api_hash: HASH,
        login_id: "login-1",
      })
    );
  });

  it("submits a pasted session string when the advanced method is used", async () => {
    const { onSubmit } = setup();
    goToSession();
    fireEvent.click(screen.getByRole("button", { name: /Ya tengo una session string/ }));
    type("Session string", `  ${SESSION}  `);
    next();
    expect(screen.getByText(/Incluida/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Vincular cuenta/ }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        name: "Cuenta Producción",
        phone: PHONE,
        api_id: "12345678",
        api_hash: HASH,
        session_string: SESSION,
      })
    );
  });

  it("omits both session and login_id when the session was skipped", async () => {
    const { onSubmit } = setup();
    goToSession();
    next();
    expect(screen.getByText(/Pendiente/)).toBeInTheDocument();
    linkWithoutSession();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const payload = onSubmit.mock.calls[0][0];
    expect(payload.session_string).toBeUndefined();
    expect(payload.login_id).toBeUndefined();
  });

  it("resets to step 1 with empty fields after a successful link", async () => {
    setup();
    goToSession();
    next();
    linkWithoutSession();
    await waitFor(() => expect(currentStep()).toHaveAccessibleName(/Paso 1/));
    expect(screen.getByLabelText("Telegram API ID")).toHaveValue("");
  });

  it("stays on the review step with an error when saving fails", async () => {
    setup(makeApi(), vi.fn().mockResolvedValue(false));
    goToSession();
    next();
    linkWithoutSession();
    expect(await screen.findByText(/No se pudo vincular/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Vincular cuenta/ })).toBeEnabled();
  });
});


describe("ConnectAccountWizard: unfinished sign-in is never silent", () => {
  const withPasswordPending = async () => {
    const api = makeApi({ submitCode: vi.fn().mockResolvedValue({ status: "password_required" }) });
    const utils = setup(api);
    goToSession();
    await requestCode();
    await verifyCode();
    await screen.findByLabelText("Contraseña de verificación en dos pasos");
    return utils;
  };

  it("says exactly what is missing while the code has not been entered", async () => {
    setup();
    goToSession();
    await requestCode();
    expect(screen.getByText(/Falta ingresar el código/i)).toBeInTheDocument();
  });

  it("says the 2FA password is missing when the account has two-step verification", async () => {
    await withPasswordPending();
    expect(screen.getByText(/Falta la contraseña de verificación en dos pasos/i)).toBeInTheDocument();
  });

  it("asks before leaving the Session step with the sign-in unfinished and names the missing piece", async () => {
    await withPasswordPending();
    next();
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Falta terminar el inicio de sesión/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/contraseña de verificación en dos pasos/i)).toBeInTheDocument();
  });

  it("stays on the Session step when the user chooses to keep going with the sign-in", async () => {
    await withPasswordPending();
    next();
    fireEvent.click(await screen.findByRole("button", { name: /Seguir con el inicio de sesión/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(currentStep()).toHaveAccessibleName(/Paso 3/);
    expect(screen.getByLabelText("Contraseña de verificación en dos pasos")).toBeInTheDocument();
  });

  it("moves on without a session only after an explicit confirmation", async () => {
    await withPasswordPending();
    next();
    fireEvent.click(await screen.findByRole("button", { name: /Continuar sin sesión/ }));
    await waitFor(() => expect(currentStep()).toHaveAccessibleName(/Paso 4/));
  });

  it("asks before linking an account that has no session and does not submit on cancel", async () => {
    const { onSubmit } = setup();
    goToSession();
    next();
    fireEvent.click(screen.getByRole("button", { name: /Vincular cuenta/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: /Vincular sin sesión/ })).toBeInTheDocument();
    expect(within(dialog).getByText(/no podrá leer chats ni publicar/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /Cancelar/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("names the missing 2FA password in the confirmation when linking with the sign-in unfinished", async () => {
    await withPasswordPending();
    next();
    fireEvent.click(await screen.findByRole("button", { name: /Continuar sin sesión/ }));
    await waitFor(() => expect(currentStep()).toHaveAccessibleName(/Paso 4/));
    fireEvent.click(screen.getByRole("button", { name: /Vincular cuenta/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/contraseña de verificación en dos pasos/i)).toBeInTheDocument();
  });

  it("discards the unfinished login on the server when the account is linked without a session", async () => {
    const { api, onSubmit } = await withPasswordPending();
    next();
    fireEvent.click(await screen.findByRole("button", { name: /Continuar sin sesión/ }));
    await waitFor(() => expect(currentStep()).toHaveAccessibleName(/Paso 4/));
    linkWithoutSession();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(api.cancel).toHaveBeenCalledWith("login-1");
    expect(onSubmit.mock.calls[0][0].login_id).toBeUndefined();
  });

  it("does not ask anything when the session is verified", async () => {
    setup();
    goToSession();
    await requestCode();
    await verifyCode();
    await screen.findByText(/Sesión verificada/i);
    next();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(currentStep()).toHaveAccessibleName(/Paso 4/);
    fireEvent.click(screen.getByRole("button", { name: /Vincular cuenta/ }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
