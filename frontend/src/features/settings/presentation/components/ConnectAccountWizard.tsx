import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Copy, ExternalLink, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Textarea } from "@/shared/components/ui/textarea";
import { OptionCard } from "@/shared/components/OptionCard";
import { ConfirmDialog } from "@/shared/components/ui/confirm-dialog";
import { cn } from "@/shared/lib/utils";
import { TelegramLoginError, type PhoneLoginApi } from "@/features/auth/domain/telegramLogin";
import { PhoneLoginPanel, type PhoneLoginPhase } from "./PhoneLoginPanel";
import {
  MY_TELEGRAM_APPS_URL,
  buildSessionSnippet,
  maskSecret,
  validateApiHash,
  validateApiId,
} from "../../domain/accountWizard";

export interface ConnectAccountPayload {
  name: string;
  phone: string;
  api_id: string;
  api_hash: string;
  session_string?: string;
  /** Phone login authorized on the server; the session itself never reaches the browser. */
  login_id?: string;
}

interface ConnectAccountWizardProps {
  onSubmit: (payload: ConnectAccountPayload) => Promise<boolean>;
  phoneLoginApi: PhoneLoginApi;
  suggestedName?: string;
}

type SessionMethod = "phone" | "script";

interface LoginState {
  phase: PhoneLoginPhase;
  id: string | null;
  busy: boolean;
  error: string | null;
}

interface WizardState {
  step: number;
  apiId: string;
  apiHash: string;
  session: string;
  name: string;
  phone: string;
  method: SessionMethod;
  login: LoginState;
  copied: boolean;
  submitting: boolean;
  error: string | null;
  confirm: "leave-session" | "link-without-session" | null;
}

const STEPS = ["Credenciales de API", "Identificación", "Sesión", "Revisar y vincular"] as const;

const IDLE_LOGIN: LoginState = { phase: "idle", id: null, busy: false, error: null };

/** Server reasons after which the pending login is gone and a new code must be requested. */
const LOGIN_RESET_CODES = new Set(["code_expired", "too_many_attempts", "login_not_found"]);

const initialState = (name: string): WizardState => ({
  step: 0,
  apiId: "",
  apiHash: "",
  session: "",
  name,
  phone: "",
  method: "phone",
  login: IDLE_LOGIN,
  copied: false,
  submitting: false,
  error: null,
  confirm: null,
});

const FIELD = "bg-secondary/50 rounded-md px-2.5 py-1.5 h-8";

export const ConnectAccountWizard: React.FC<ConnectAccountWizardProps> = ({
  onSubmit,
  phoneLoginApi,
  suggestedName = "Cuenta Principal",
}) => {
  const [state, setState] = useState<WizardState>(() => initialState(suggestedName));

  // Lets the unmount cleanup discard a pending login without re-subscribing on every keystroke.
  const pendingLoginId = useRef<string | null>(null);
  pendingLoginId.current = state.login.id;
  useEffect(
    () => () => {
      if (pendingLoginId.current) void phoneLoginApi.cancel(pendingLoginId.current).catch(() => undefined);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const apiIdError = state.apiId ? validateApiId(state.apiId) : null;
  const apiHashError = state.apiHash ? validateApiHash(state.apiHash) : null;

  const isStepValid = (index: number): boolean => {
    if (index === 0) return !validateApiId(state.apiId) && !validateApiHash(state.apiHash);
    if (index === 1) return state.name.trim().length > 0;
    return true;
  };
  const canReach = (index: number): boolean => STEPS.slice(0, index).every((_, i) => isStepValid(i));

  const update = (patch: Partial<WizardState>) => setState((s) => ({ ...s, ...patch, error: null }));
  const goTo = (step: number) => setState((s) => ({ ...s, step, error: null }));

  const discardLogin = (loginId: string | null) => {
    if (loginId) void phoneLoginApi.cancel(loginId).catch(() => undefined);
  };

  /** The pending login is bound to the API credentials it was started with. */
  const changeApi = (patch: { apiId?: string; apiHash?: string }) => {
    discardLogin(state.login.id);
    update({ ...patch, login: IDLE_LOGIN });
  };

  const setLogin = (patch: Partial<LoginState>) => setState((s) => ({ ...s, login: { ...s.login, ...patch } }));

  const failLogin = (e: unknown) => {
    const message = e instanceof Error ? e.message : "No se pudo completar el inicio de sesión.";
    if (e instanceof TelegramLoginError && LOGIN_RESET_CODES.has(e.code)) {
      setState((s) => ({ ...s, login: { ...IDLE_LOGIN, error: message } }));
    } else {
      setLogin({ busy: false, error: message });
    }
  };

  const sendCode = async () => {
    setLogin({ busy: true, error: null });
    try {
      const challenge = await phoneLoginApi.start({
        api_id: state.apiId.trim(),
        api_hash: state.apiHash.trim(),
        phone: state.phone.trim(),
      });
      setState((s) => ({ ...s, login: { phase: "code", id: challenge.login_id, busy: false, error: null } }));
    } catch (e) {
      failLogin(e);
    }
  };

  const verify = async (action: () => Promise<{ status: string }>) => {
    setLogin({ busy: true, error: null });
    try {
      const { status } = await action();
      setLogin({ phase: status === "authorized" ? "authorized" : "password", busy: false, error: null });
    } catch (e) {
      failLogin(e);
    }
  };

  const submitCode = (code: string) => verify(() => phoneLoginApi.submitCode(state.login.id!, code.trim()));
  const submitPassword = (password: string) => verify(() => phoneLoginApi.submitPassword(state.login.id!, password));

  const restartLogin = () => {
    discardLogin(state.login.id);
    setLogin({ ...IDLE_LOGIN });
  };

  const snippet = buildSessionSnippet(state.apiId, state.apiHash);

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setState((s) => ({ ...s, copied: true }));
    } catch {
      setState((s) => ({ ...s, copied: false }));
    }
  };

  const phoneAuthorized = state.method === "phone" && state.login.phase === "authorized" && Boolean(state.login.id);
  const pastedSession = state.method === "script" ? state.session.trim() : "";
  const hasSession = phoneAuthorized || Boolean(pastedSession);

  const loginInProgress =
    state.method === "phone" && (state.login.phase === "code" || state.login.phase === "password");

  /** What is missing for a usable session, in the user's terms. Null when the session is ready. */
  const sessionGap: string | null = hasSession
    ? null
    : loginInProgress && state.login.phase === "code"
    ? "Falta ingresar el código que te enviamos por Telegram."
    : loginInProgress
    ? "Falta la contraseña de verificación en dos pasos."
    : "Todavía no iniciaste sesión: la cuenta no podrá leer chats ni publicar hasta que agregues una sesión.";

  const closeConfirm = () => setState((s) => ({ ...s, confirm: null }));

  const goNext = () => {
    if (state.step === 2 && loginInProgress) {
      setState((s) => ({ ...s, confirm: "leave-session" }));
    } else {
      goTo(state.step + 1);
    }
  };

  const requestLink = () => {
    if (hasSession) void submit();
    else setState((s) => ({ ...s, confirm: "link-without-session" }));
  };

  const submit = async () => {
    setState((s) => ({ ...s, submitting: true, error: null, confirm: null }));
    const payload: ConnectAccountPayload = {
      name: state.name.trim(),
      phone: state.phone.trim(),
      api_id: state.apiId.trim(),
      api_hash: state.apiHash.trim(),
    };
    if (phoneAuthorized) payload.login_id = state.login.id!;
    else if (pastedSession) payload.session_string = pastedSession;

    const ok = await onSubmit(payload);
    if (ok) {
      // A login that never finished would otherwise keep a Telegram connection open until it expires.
      if (!phoneAuthorized) discardLogin(state.login.id);
      setState(initialState(suggestedName));
    } else {
      setState((s) => ({
        ...s,
        submitting: false,
        error: phoneAuthorized
          ? "No se pudo vincular la cuenta. Si pasó mucho tiempo, volvé al paso Sesión y verificá de nuevo."
          : "No se pudo vincular la cuenta. Revisá los datos e intentá de nuevo.",
      }));
    }
  };

  const isLast = state.step === STEPS.length - 1;

  return (
    <div className="space-y-4">
      {/* Progress */}
      <ol aria-label="Pasos para vincular una cuenta" className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {STEPS.map((title, i) => {
          const active = state.step === i;
          const done = i < state.step;
          return (
            <li key={title} className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                variant="ghost"
                aria-label={`Paso ${i + 1}: ${title}`}
                aria-current={active ? "step" : undefined}
                disabled={!canReach(i)}
                onClick={() => goTo(i)}
                className={cn(
                  "h-auto gap-1.5 px-2 py-1 rounded-md text-[11px]",
                  active ? "bg-primary/15 text-primary" : "text-muted-foreground"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-4 w-4 items-center justify-center rounded-full border text-[11px] font-mono",
                    active || done ? "border-primary bg-primary text-primary-foreground" : "border-border"
                  )}
                >
                  {done ? <Check className="h-2.5 w-2.5" /> : i + 1}
                </span>
                <span className="hidden sm:inline">{title}</span>
              </Button>
              {i < STEPS.length - 1 && <span aria-hidden="true" className="h-px w-3 bg-border" />}
            </li>
          );
        })}
      </ol>

      {/* Step 1: API credentials */}
      {state.step === 0 && (
        <section className="space-y-3">
          <div className="space-y-1.5">
            <h3 className="text-xs font-bold text-foreground">1. Obtené tus credenciales de API</h3>
            <p className="text-[11px] text-muted-foreground">
              Telegram entrega un API ID y un API Hash gratis a cada cuenta. Son personales: no los compartas.
            </p>
            <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-muted-foreground">
              <li>Abrí el sitio de Telegram e iniciá sesión con tu número.</li>
              <li>Entrá a «API development tools» y completá el formulario (el nombre es libre).</li>
              <li>Copiá <strong className="text-foreground">App api_id</strong> y <strong className="text-foreground">App api_hash</strong> en los campos de abajo.</li>
            </ol>
            <Button asChild variant="outline" size="sm" className="h-7 gap-1.5">
              <a href={MY_TELEGRAM_APPS_URL} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                Abrir my.telegram.org
              </a>
            </Button>
          </div>

          <div className="space-y-1">
            <label htmlFor="wiz-api-id" className="text-[11px] font-semibold text-foreground">
              Telegram API ID <span className="text-rose-500">*</span>
            </label>
            <Input
              id="wiz-api-id"
              aria-label="Telegram API ID"
              value={state.apiId}
              onChange={(e) => changeApi({ apiId: e.target.value })}
              placeholder="Ej: 12345678"
              inputMode="numeric"
              autoComplete="off"
              aria-invalid={Boolean(apiIdError)}
              className={cn(FIELD, "font-mono")}
            />
            {apiIdError && <p className="text-[11px] text-rose-500">{apiIdError}</p>}
          </div>

          <div className="space-y-1">
            <label htmlFor="wiz-api-hash" className="text-[11px] font-semibold text-foreground">
              Telegram API Hash <span className="text-rose-500">*</span>
            </label>
            <Input
              id="wiz-api-hash"
              aria-label="Telegram API Hash"
              type="password"
              value={state.apiHash}
              onChange={(e) => changeApi({ apiHash: e.target.value })}
              placeholder="32 caracteres (0-9 y a-f)"
              autoComplete="new-password"
              aria-invalid={Boolean(apiHashError)}
              className={cn(FIELD, "font-mono")}
            />
            {apiHashError && <p className="text-[11px] text-rose-500">{apiHashError}</p>}
          </div>
        </section>
      )}

      {/* Step 2: identity */}
      {state.step === 1 && (
        <section className="space-y-3">
          <div className="space-y-1">
            <h3 className="text-xs font-bold text-foreground">2. Identificá la cuenta</h3>
            <p className="text-[11px] text-muted-foreground">
              Elegí un nombre que te ayude a reconocerla (por ejemplo «Producción» o «Personal»).
            </p>
          </div>
          <div className="space-y-1">
            <label htmlFor="wiz-name" className="text-[11px] font-semibold text-foreground">
              Etiqueta de la cuenta <span className="text-rose-500">*</span>
            </label>
            <Input
              id="wiz-name"
              aria-label="Etiqueta de la cuenta"
              value={state.name}
              onChange={(e) => update({ name: e.target.value })}
              placeholder="Ej: Cuenta Producción / Personal"
              autoComplete="off"
              className={FIELD}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="wiz-phone" className="text-[11px] font-semibold text-foreground">
              Teléfono (opcional)
            </label>
            <Input
              id="wiz-phone"
              aria-label="Teléfono (opcional)"
              value={state.phone}
              onChange={(e) => update({ phone: e.target.value })}
              placeholder="+54 9 11 1234-5678"
              inputMode="tel"
              autoComplete="off"
              className={FIELD}
            />
          </div>
        </section>
      )}

      {/* Step 3: session */}
      {state.step === 2 && (
        <section className="space-y-3">
          <div className="space-y-1">
            <h3 className="text-xs font-bold text-foreground">3. Iniciá sesión en la cuenta</h3>
            <p className="text-[11px] text-muted-foreground">
              La app necesita una sesión de Telegram para leer chats y publicar. Elegí cómo obtenerla.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <OptionCard
              selected={state.method === "phone"}
              className="rounded"
              onClick={() => update({ method: "phone" })}
            >
              <span className="text-[11px] font-semibold">Con mi teléfono (recomendado)</span>
              <span className="text-[11px] text-muted-foreground leading-tight">
                Telegram te envía un código. Sin scripts ni copiar nada.
              </span>
            </OptionCard>
            <OptionCard
              selected={state.method === "script"}
              className="rounded"
              onClick={() => update({ method: "script" })}
            >
              <span className="text-[11px] font-semibold">Ya tengo una session string</span>
              <span className="text-[11px] text-muted-foreground leading-tight">
                Avanzado: pegá una sesión generada con un script.
              </span>
            </OptionCard>
          </div>

          {state.method === "phone" ? (
            <PhoneLoginPanel
              phone={state.phone}
              phase={state.login.phase}
              busy={state.login.busy}
              error={state.login.error}
              onPhoneChange={(value) => update({ phone: value })}
              onSendCode={sendCode}
              onSubmitCode={submitCode}
              onSubmitPassword={submitPassword}
              onRestart={restartLogin}
            />
          ) : (
            <div className="space-y-3">
              <p className="text-[11px] text-muted-foreground">
                Ejecutá este script en tu computadora (ya lleva tus credenciales), ingresá tu teléfono y el código que
                te llega a Telegram, y pegá el resultado abajo.
              </p>
              <div className="relative rounded-md border border-border bg-black/30">
                <pre
                  data-testid="session-snippet"
                  className="overflow-x-auto p-2.5 pr-24 text-[11px] leading-relaxed font-mono text-foreground"
                >
                  {snippet}
                </pre>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={copySnippet}
                  className="absolute right-1.5 top-1.5 h-6 gap-1 px-2"
                  aria-label={state.copied ? "Copiado" : "Copiar script"}
                >
                  {state.copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {state.copied ? "Copiado" : "Copiar"}
                </Button>
              </div>
              <div className="space-y-1">
                <label htmlFor="wiz-session" className="text-[11px] font-semibold text-foreground">
                  Session string
                </label>
                <Textarea
                  id="wiz-session"
                  aria-label="Session string"
                  rows={3}
                  value={state.session}
                  onChange={(e) => update({ session: e.target.value })}
                  placeholder="1BVtsOHQBu7... (pegá aquí el resultado del script)"
                  autoComplete="off"
                  spellCheck={false}
                  className="bg-secondary/50 rounded-md px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
                La session string da acceso completo a tu cuenta: tratala como una contraseña. Aquí se guarda cifrada
                (AES-256).
              </p>
            </div>
          )}

          {!hasSession && (
            <p
              role="status"
              className="flex items-start gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-500 dark:text-amber-300"
            >
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {loginInProgress
                  ? `Sesión pendiente: ${sessionGap!.charAt(0).toLowerCase()}${sessionGap!.slice(1)}`
                  : "Sesión pendiente: sin una sesión válida la cuenta se guarda, pero no podrá leer chats ni publicar hasta que la agregues."}
              </span>
            </p>
          )}
        </section>
      )}

      {/* Step 4: review */}
      {state.step === 3 && (
        <section className="space-y-3">
          <h3 className="text-xs font-bold text-foreground">4. Revisá y vinculá</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 rounded-md border border-border bg-secondary/30 p-3 text-[11px]">
            <dt className="text-muted-foreground">Etiqueta</dt>
            <dd className="font-semibold text-foreground">{state.name.trim()}</dd>
            <dt className="text-muted-foreground">Teléfono</dt>
            <dd className="font-mono text-foreground">{state.phone.trim() || "—"}</dd>
            <dt className="text-muted-foreground">API ID</dt>
            <dd className="font-mono text-foreground">{state.apiId.trim()}</dd>
            <dt className="text-muted-foreground">API Hash</dt>
            <dd className="font-mono text-foreground">{maskSecret(state.apiHash.trim())}</dd>
            <dt className="text-muted-foreground">Sesión</dt>
            <dd className={cn("font-semibold", hasSession ? "text-emerald-500" : "text-amber-500")}>
              {phoneAuthorized ? "Verificada con tu teléfono" : pastedSession ? "Incluida" : "Pendiente"}
            </dd>
          </dl>
          {state.error && (
            <p role="alert" className="text-[11px] text-rose-500">
              {state.error}
            </p>
          )}
        </section>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => goTo(state.step - 1)}
          disabled={state.step === 0 || state.submitting}
          className={cn("h-8", state.step === 0 && "invisible")}
        >
          Atrás
        </Button>
        {isLast ? (
          <Button type="button" size="sm" onClick={requestLink} disabled={state.submitting} className="h-8 gap-1.5 font-semibold">
            {state.submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Vincular cuenta
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            onClick={goNext}
            disabled={!isStepValid(state.step) || state.login.busy}
            className="h-8 font-semibold"
          >
            Siguiente
          </Button>
        )}
      </div>

      <ConfirmDialog
        isOpen={state.confirm === "leave-session"}
        onClose={closeConfirm}
        onConfirm={() => setState((s) => ({ ...s, confirm: null, step: 3, error: null }))}
        title="Falta terminar el inicio de sesión"
        description={`${sessionGap ?? ""} Si continuás, la cuenta quedará sin sesión.`}
        confirmLabel="Continuar sin sesión"
        cancelLabel="Seguir con el inicio de sesión"
        variant="default"
      />
      <ConfirmDialog
        isOpen={state.confirm === "link-without-session"}
        onClose={closeConfirm}
        onConfirm={() => void submit()}
        title="¿Vincular sin sesión?"
        description={`${sessionGap ?? ""} Podés vincularla igual y agregar la sesión más tarde volviendo a vincularla.`}
        confirmLabel="Vincular sin sesión"
        variant="default"
      />
    </div>
  );
};
