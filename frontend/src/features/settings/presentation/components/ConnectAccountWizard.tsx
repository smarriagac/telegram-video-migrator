import React, { useState } from "react";
import { AlertTriangle, Check, Copy, ExternalLink, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Textarea } from "@/shared/components/ui/textarea";
import { cn } from "@/shared/lib/utils";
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
}

interface ConnectAccountWizardProps {
  onSubmit: (payload: ConnectAccountPayload) => Promise<boolean>;
  suggestedName?: string;
}

interface WizardState {
  step: number;
  apiId: string;
  apiHash: string;
  session: string;
  name: string;
  phone: string;
  copied: boolean;
  submitting: boolean;
  error: string | null;
}

const STEPS = ["Credenciales de API", "Sesión", "Identificación", "Revisar y vincular"] as const;

const initialState = (name: string): WizardState => ({
  step: 0,
  apiId: "",
  apiHash: "",
  session: "",
  name,
  phone: "",
  copied: false,
  submitting: false,
  error: null,
});

const FIELD = "bg-secondary/50 rounded-md px-2.5 py-1.5 h-8";

export const ConnectAccountWizard: React.FC<ConnectAccountWizardProps> = ({
  onSubmit,
  suggestedName = "Cuenta Principal",
}) => {
  const [state, setState] = useState<WizardState>(() => initialState(suggestedName));

  const apiIdError = state.apiId ? validateApiId(state.apiId) : null;
  const apiHashError = state.apiHash ? validateApiHash(state.apiHash) : null;

  const isStepValid = (index: number): boolean => {
    if (index === 0) return !validateApiId(state.apiId) && !validateApiHash(state.apiHash);
    if (index === 2) return state.name.trim().length > 0;
    return true;
  };
  const canReach = (index: number): boolean => STEPS.slice(0, index).every((_, i) => isStepValid(i));

  const update = (patch: Partial<WizardState>) => setState((s) => ({ ...s, ...patch, error: null }));
  const goTo = (step: number) => setState((s) => ({ ...s, step, error: null }));

  const snippet = buildSessionSnippet(state.apiId, state.apiHash);

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setState((s) => ({ ...s, copied: true }));
    } catch {
      setState((s) => ({ ...s, copied: false }));
    }
  };

  const submit = async () => {
    setState((s) => ({ ...s, submitting: true, error: null }));
    const ok = await onSubmit({
      name: state.name.trim(),
      phone: state.phone.trim(),
      api_id: state.apiId.trim(),
      api_hash: state.apiHash.trim(),
      session_string: state.session.trim() || undefined,
    });
    if (ok) {
      setState(initialState(suggestedName));
    } else {
      setState((s) => ({
        ...s,
        submitting: false,
        error: "No se pudo vincular la cuenta. Revisá los datos e intentá de nuevo.",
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
              onChange={(e) => update({ apiId: e.target.value })}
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
              onChange={(e) => update({ apiHash: e.target.value })}
              placeholder="32 caracteres (0-9 y a-f)"
              autoComplete="new-password"
              aria-invalid={Boolean(apiHashError)}
              className={cn(FIELD, "font-mono")}
            />
            {apiHashError && <p className="text-[11px] text-rose-500">{apiHashError}</p>}
          </div>
        </section>
      )}

      {/* Step 2: session string */}
      {state.step === 1 && (
        <section className="space-y-3">
          <div className="space-y-1.5">
            <h3 className="text-xs font-bold text-foreground">2. Generá la sesión de tu cuenta</h3>
            <p className="text-[11px] text-muted-foreground">
              La app no inicia sesión por código: necesita una <strong className="text-foreground">session string</strong>.
              Se genera una sola vez en tu computadora con este script (ya lleva tus credenciales). Ejecutalo,
              ingresá tu teléfono y el código que te llega a Telegram, y pegá el resultado abajo.
            </p>
          </div>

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
            La session string da acceso completo a tu cuenta: tratala como una contraseña. Aquí se guarda cifrada (AES-256).
          </p>

          {!state.session.trim() && (
            <p
              role="status"
              className="flex items-start gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-500 dark:text-amber-300"
            >
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                Sesión pendiente: sin una sesión válida la cuenta se guarda, pero no podrá leer chats ni publicar
                hasta que la agregues.
              </span>
            </p>
          )}
        </section>
      )}

      {/* Step 3: identity */}
      {state.step === 2 && (
        <section className="space-y-3">
          <div className="space-y-1">
            <h3 className="text-xs font-bold text-foreground">3. Identificá la cuenta</h3>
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
            <dd className={cn("font-semibold", state.session.trim() ? "text-emerald-500" : "text-amber-500")}>
              {state.session.trim() ? "Incluida" : "Pendiente"}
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
          <Button type="button" size="sm" onClick={submit} disabled={state.submitting} className="h-8 gap-1.5 font-semibold">
            {state.submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Vincular cuenta
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            onClick={() => goTo(state.step + 1)}
            disabled={!isStepValid(state.step)}
            className="h-8 font-semibold"
          >
            Siguiente
          </Button>
        )}
      </div>
    </div>
  );
};
