"use server";

import { getStaffContext, requireAllowed } from "@/lib/data/staff-context";
import { clearCashflowUnlock, grantCashflowUnlock, isCashflowUnlocked, isWeakPin } from "@/lib/data/cashflow-lock";
import { logEvent } from "@/lib/data/log-event";
import { permissions } from "@/lib/permissions";

// PIN di Cashflow (migration 0023). Il PIN non viene mai registrato nei Logs:
// si registrano solo sblocchi, errori e cambi.

export type PinFormState = { error?: string; success?: boolean } | undefined;

const LOCKED_MESSAGE = "Troppi PIN sbagliati: riprova tra 15 minuti.";

async function ownerContext() {
  const ctx = await getStaffContext();
  requireAllowed(permissions.viewCashflow(ctx.profile.role));
  return ctx;
}

function readPin(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

export async function verifyCashflowPin(_prev: PinFormState, formData: FormData): Promise<PinFormState> {
  const { supabase, profile } = await ownerContext();
  const pin = readPin(formData, "pin");
  if (!/^\d{6}$/.test(pin)) return { error: "Il PIN è di 6 cifre." };

  const { data: result, error } = await supabase.rpc("verify_cashflow_pin", { p_pin: pin });
  if (error) return { error: "Non è stato possibile verificare il PIN." };

  if (result === "ok") {
    await grantCashflowUnlock(profile.id);
    await logEvent(supabase, "cashflow_unlocked");
    return { success: true };
  }
  if (result === "locked") {
    await logEvent(supabase, "cashflow_pin_locked");
    return { error: LOCKED_MESSAGE };
  }
  if (result === "none") return { error: "Non hai ancora impostato il PIN: ricarica la pagina." };
  await logEvent(supabase, "cashflow_pin_failed");
  return { error: "PIN errato." };
}

// Primo accesso: il Super User sceglie il suo PIN.
export async function setupCashflowPin(_prev: PinFormState, formData: FormData): Promise<PinFormState> {
  const { supabase, profile } = await ownerContext();
  const pin = readPin(formData, "pin");
  const confirm = readPin(formData, "confirm");
  if (!/^\d{6}$/.test(pin)) return { error: "Il PIN deve essere di 6 cifre." };
  if (isWeakPin(pin)) return { error: "PIN troppo semplice: evita cifre tutte uguali o in sequenza." };
  if (pin !== confirm) return { error: "I due PIN non coincidono." };

  const { data: status } = await supabase.rpc("cashflow_pin_status");
  if (status !== "none") return { error: "Il PIN è già impostato: ricarica la pagina." };

  const { data: result, error } = await supabase.rpc("set_cashflow_pin", { p_new: pin });
  if (error || result !== "ok") return { error: "Non è stato possibile salvare il PIN." };

  await grantCashflowUnlock(profile.id);
  await logEvent(supabase, "cashflow_pin_set");
  return { success: true };
}

// Cambio PIN (da Cashflow già sbloccato): serve quello attuale.
export async function changeCashflowPin(_prev: PinFormState, formData: FormData): Promise<PinFormState> {
  const { supabase, profile } = await ownerContext();
  if (!(await isCashflowUnlocked(profile.id))) return { error: "Sessione scaduta: reinserisci il PIN." };

  const current = readPin(formData, "current");
  const pin = readPin(formData, "pin");
  const confirm = readPin(formData, "confirm");
  if (!/^\d{6}$/.test(pin)) return { error: "Il nuovo PIN deve essere di 6 cifre." };
  if (isWeakPin(pin)) return { error: "PIN troppo semplice: evita cifre tutte uguali o in sequenza." };
  if (pin !== confirm) return { error: "I due PIN nuovi non coincidono." };

  const { data: result, error } = await supabase.rpc("set_cashflow_pin", { p_new: pin, p_current: current });
  if (error) return { error: "Non è stato possibile cambiare il PIN." };
  if (result === "locked") {
    await clearCashflowUnlock();
    await logEvent(supabase, "cashflow_pin_locked");
    return { error: LOCKED_MESSAGE };
  }
  if (result === "wrong") {
    await logEvent(supabase, "cashflow_pin_failed");
    return { error: "PIN attuale errato." };
  }
  if (result !== "ok") return { error: "Non è stato possibile cambiare il PIN." };

  await grantCashflowUnlock(profile.id);
  await logEvent(supabase, "cashflow_pin_changed");
  return { success: true };
}

// Attività nella pagina: sposta in avanti i 30 minuti. Se lo sblocco è già
// scaduto non lo rinnova (serve di nuovo il PIN).
export async function keepCashflowUnlocked(): Promise<{ unlocked: boolean }> {
  const { profile } = await ownerContext();
  if (!(await isCashflowUnlocked(profile.id))) return { unlocked: false };
  await grantCashflowUnlock(profile.id);
  return { unlocked: true };
}

// "Blocca ora", o 30 minuti senza attività sulla pagina.
export async function lockCashflow() {
  await ownerContext();
  await clearCashflowUnlock();
}
