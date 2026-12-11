"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Lock } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PasswordInput } from "@/components/ui/password-input";
import {
  changeCashflowPin,
  keepCashflowUnlocked,
  lockCashflow,
  setupCashflowPin,
  verifyCashflowPin,
  type PinFormState,
} from "./actions";

// Campo PIN: 6 cifre, tastierino numerico su telefono, nascosto.
function PinField({ id, name, label, autoFocus }: { id: string; name: string; label: string; autoFocus?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <PasswordInput
        id={id}
        name={name}
        inputMode="numeric"
        pattern="\d{6}"
        minLength={6}
        maxLength={6}
        autoComplete="off"
        required
        autoFocus={autoFocus}
        className="tracking-[0.4em]"
      />
    </div>
  );
}

// Schermata al posto dei dati di Cashflow finché non si inserisce il PIN.
// mode "setup": primo accesso, il Super User sceglie il suo PIN.
export function CashflowPinGate({ mode }: { mode: "verify" | "setup" | "locked" }) {
  const [state, formAction, pending] = useActionState<PinFormState, FormData>(
    mode === "setup" ? setupCashflowPin : verifyCashflowPin,
    undefined,
  );

  return (
    <Card className="mx-auto w-full max-w-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lock className="h-4 w-4" /> Cashflow protetto
        </CardTitle>
        <CardDescription>
          {mode === "setup"
            ? "Primo accesso: scegli un PIN di 6 cifre. Te lo chiederemo ogni volta che entri in Cashflow e dopo 30 minuti di inattività."
            : "Inserisci il tuo PIN di 6 cifre per vedere Cashflow. Dopo 30 minuti di inattività viene richiesto di nuovo."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {mode === "locked" ? (
          <p className="text-sm text-status-red">Troppi PIN sbagliati: riprova tra 15 minuti.</p>
        ) : (
          <form action={formAction} className="flex flex-col gap-4">
            <PinField id="pin" name="pin" label={mode === "setup" ? "Nuovo PIN" : "PIN"} autoFocus />
            {mode === "setup" && <PinField id="confirm" name="confirm" label="Conferma PIN" />}
            {state?.error && <p className="text-sm text-status-red">{state.error}</p>}
            <Button type="submit" disabled={pending}>
              {pending ? "Verifica…" : mode === "setup" ? "Salva PIN ed entra" : "Entra"}
            </Button>
            {mode === "verify" && (
              <p className="text-xs text-muted-foreground">
                PIN dimenticato? Chiedi all&apos;altro Super User di reimpostarlo da Utenti.
              </p>
            )}
          </form>
        )}
      </CardContent>
    </Card>
  );
}

const ACTIVITY_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"] as const;
const PING_EVERY_MS = 2 * 60 * 1000;
const CHECK_EVERY_MS = 30 * 1000;

// Con Cashflow sbloccato: l'attività sulla pagina rinnova i 30 minuti; dopo
// 30 minuti senza attività la pagina si blocca e torna la richiesta del PIN.
export function CashflowSessionGuard({ idleMs }: { idleMs: number }) {
  const router = useRouter();
  const lastActivity = useRef(0);
  const lastPing = useRef(0);
  const [changeOpen, setChangeOpen] = useState(false);

  useEffect(() => {
    lastActivity.current = Date.now();
    lastPing.current = Date.now();
    let stopped = false;

    async function ping() {
      lastPing.current = Date.now();
      const { unlocked } = await keepCashflowUnlocked();
      if (!unlocked && !stopped) router.refresh();
    }

    function onActivity() {
      lastActivity.current = Date.now();
      if (Date.now() - lastPing.current >= PING_EVERY_MS) void ping();
    }

    async function checkIdle() {
      if (stopped || Date.now() - lastActivity.current < idleMs) return;
      stopped = true;
      await lockCashflow();
      router.refresh();
    }

    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    document.addEventListener("visibilitychange", checkIdle);
    const timer = window.setInterval(checkIdle, CHECK_EVERY_MS);
    return () => {
      stopped = true;
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
      document.removeEventListener("visibilitychange", checkIdle);
      window.clearInterval(timer);
    };
  }, [idleMs, router]);

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 text-xs text-muted-foreground">
      <span>Si blocca dopo 30 minuti di inattività.</span>
      <button
        type="button"
        onClick={() => setChangeOpen(true)}
        className="flex items-center gap-1 rounded-md border border-border px-2.5 py-1 hover:bg-muted"
      >
        <KeyRound className="h-3.5 w-3.5" /> Cambia PIN
      </button>
      <form action={lockCashflow}>
        <button type="submit" className="flex items-center gap-1 rounded-md border border-border px-2.5 py-1 hover:bg-muted">
          <Lock className="h-3.5 w-3.5" /> Blocca ora
        </button>
      </form>
      <Modal open={changeOpen} onClose={() => setChangeOpen(false)} title="Cambia PIN Cashflow">
        {changeOpen && <ChangePinForm onDone={() => setChangeOpen(false)} />}
      </Modal>
    </div>
  );
}

function ChangePinForm({ onDone }: { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<PinFormState, FormData>(changeCashflowPin, undefined);

  useEffect(() => {
    if (!state?.success) return;
    const timer = window.setTimeout(onDone, 1200);
    return () => window.clearTimeout(timer);
  }, [state, onDone]);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <PinField id="current-pin" name="current" label="PIN attuale" autoFocus />
      <PinField id="new-pin" name="pin" label="Nuovo PIN" />
      <PinField id="confirm-pin" name="confirm" label="Conferma nuovo PIN" />
      {state?.error && <p className="text-sm text-status-red">{state.error}</p>}
      {state?.success && <p className="text-sm text-status-green">PIN cambiato.</p>}
      <Button type="submit" disabled={pending || state?.success}>
        {pending ? "Salvataggio…" : "Cambia PIN"}
      </Button>
    </form>
  );
}
