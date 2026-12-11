import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// Sblocco di Cashflow dopo il PIN (migration 0023): dura 30 minuti di
// inattività. È un cookie httpOnly firmato dal server con
// "{profilo}.{scadenza}.{firma}": vale solo per quel Super User, su quel
// browser, e non si può falsificare né allungare dal browser. Ogni attività
// nella pagina Cashflow sposta la scadenza (vedi keepCashflowUnlocked).

const COOKIE = "cashflow_sblocco";
export const CASHFLOW_IDLE_MS = 30 * 60 * 1000;

// Chiave di firma ricavata dalla chiave di servizio (solo server): nessuna
// variabile d'ambiente in più da configurare su Render.
function signingKey() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("SUPABASE_SERVICE_ROLE_KEY mancante.");
  return createHash("sha256").update(`cashflow-sblocco:${secret}`).digest();
}

function signature(profileId: string, expiresAt: number) {
  return createHmac("sha256", signingKey()).update(`${profileId}.${expiresAt}`).digest("base64url");
}

export async function isCashflowUnlocked(profileId: string): Promise<boolean> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return false;
  const [id, exp, sig] = value.split(".");
  const expiresAt = Number(exp);
  if (id !== profileId || !Number.isFinite(expiresAt) || expiresAt <= Date.now() || !sig) return false;

  const expected = Buffer.from(signature(id, expiresAt));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// Da chiamare solo in una Server Function (i cookie si scrivono solo lì).
export async function grantCashflowUnlock(profileId: string) {
  const expiresAt = Date.now() + CASHFLOW_IDLE_MS;
  (await cookies()).set(COOKIE, `${profileId}.${expiresAt}.${signature(profileId, expiresAt)}`, {
    path: "/",
    maxAge: CASHFLOW_IDLE_MS / 1000,
    sameSite: "strict",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function clearCashflowUnlock() {
  (await cookies()).delete(COOKIE);
}

// PIN troppo facili da indovinare: tutte cifre uguali o in sequenza.
export function isWeakPin(pin: string) {
  if (/^(\d)\1{5}$/.test(pin)) return true;
  const digits = pin.split("").map(Number);
  const steps = new Set(digits.slice(1).map((d, i) => d - digits[i]));
  return steps.size === 1 && (steps.has(1) || steps.has(-1));
}
