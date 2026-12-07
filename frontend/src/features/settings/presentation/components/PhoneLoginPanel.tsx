import React, { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { validatePhone } from "../../domain/accountWizard";

export type PhoneLoginPhase = "idle" | "code" | "password" | "authorized";

interface PhoneLoginPanelProps {
  phone: string;
  phase: PhoneLoginPhase;
  busy: boolean;
  error: string | null;
  onPhoneChange: (value: string) => void;
  onSendCode: () => void;
  onSubmitCode: (code: string) => void;
  onSubmitPassword: (password: string) => void;
  onRestart: () => void;
}

const FIELD = "bg-secondary/50 rounded-md px-2.5 py-1.5 h-8 font-mono";

const SecretForm: React.FC<{
  label: string;
  type: "text" | "password";
  autoComplete: string;
  inputMode?: "numeric";
  placeholder: string;
  submitLabel: string;
  busy: boolean;
  onSubmit: (value: string) => void;
}> = ({ label, type, autoComplete, inputMode, placeholder, submitLabel, busy, onSubmit }) => {
  // Remounted on every phase change, so the secret never outlives its step.
  const [value, setValue] = useState("");
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (value && !busy) onSubmit(value);
      }}
    >
      <label htmlFor={`pl-${label}`} className="text-[11px] font-semibold text-foreground">
        {label}
      </label>
      <Input
        id={`pl-${label}`}
        aria-label={label}
        type={type}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        spellCheck={false}
        disabled={busy}
        className={FIELD}
      />
      <Button type="submit" size="sm" disabled={busy || !value} className="h-8 gap-1.5 font-semibold">
        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
        {busy ? "Verificando…" : submitLabel}
      </Button>
    </form>
  );
};

export const PhoneLoginPanel: React.FC<PhoneLoginPanelProps> = ({
  phone,
  phase,
  busy,
  error,
  onPhoneChange,
  onSendCode,
  onSubmitCode,
  onSubmitPassword,
  onRestart,
}) => {
  const phoneError = phone.trim() ? validatePhone(phone) : null;

  return (
    <div className="space-y-3">
      {phase === "idle" && (
        <div className="space-y-2">
          <p className="text-[11px] text-muted-foreground">
            Ingresá el número de la cuenta que querés vincular. Telegram te enviará un código a la app (o por SMS).
          </p>
          <label htmlFor="pl-phone" className="text-[11px] font-semibold text-foreground">
            Teléfono para el código
          </label>
          <Input
            id="pl-phone"
            aria-label="Teléfono para el código"
            value={phone}
            onChange={(e) => onPhoneChange(e.target.value)}
            placeholder="+54 9 11 1234-5678"
            inputMode="tel"
            autoComplete="off"
            aria-invalid={Boolean(phoneError)}
            disabled={busy}
            className={FIELD}
          />
          {phoneError && <p className="text-[11px] text-rose-500">{phoneError}</p>}
          <Button
            type="button"
            size="sm"
            onClick={onSendCode}
            disabled={busy || validatePhone(phone) !== null}
            className="h-8 gap-1.5 font-semibold"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            {busy ? "Enviando código…" : "Enviar código"}
          </Button>
        </div>
      )}

      {phase === "code" && (
        <div className="space-y-2">
          <p className="text-[11px] text-muted-foreground">
            Te enviamos un código a Telegram (revisá la app en tus otros dispositivos o el SMS). Es válido por pocos minutos.
          </p>
          <SecretForm
            label="Código de Telegram"
            type="text"
            autoComplete="one-time-code"
            inputMode="numeric"
            placeholder="12345"
            submitLabel="Verificar código"
            busy={busy}
            onSubmit={onSubmitCode}
          />
        </div>
      )}

      {phase === "password" && (
        <div className="space-y-2">
          <p className="text-[11px] text-muted-foreground">
            Esta cuenta tiene verificación en dos pasos. Ingresá la contraseña que configuraste en Telegram.
          </p>
          <SecretForm
            label="Contraseña de verificación en dos pasos"
            type="password"
            autoComplete="off"
            placeholder="Tu contraseña de Telegram"
            submitLabel="Verificar contraseña"
            busy={busy}
            onSubmit={onSubmitPassword}
          />
        </div>
      )}

      {phase === "authorized" && (
        <p
          role="status"
          className="flex items-start gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-2 text-[11px] text-emerald-600 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Sesión verificada. Se guardará cifrada cuando vincules la cuenta; nunca pasa por tu navegador.</span>
        </p>
      )}

      {error && (
        <p role="alert" className="text-[11px] text-rose-500">
          {error}
        </p>
      )}

      {phase !== "idle" && (
        <Button type="button" variant="ghost" size="sm" onClick={onRestart} disabled={busy} className="h-7 px-2">
          {phase === "authorized" ? "Usar otro número" : "Cambiar número"}
        </Button>
      )}
    </div>
  );
};
