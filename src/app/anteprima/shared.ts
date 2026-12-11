import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { PREVIEW_MAX_AGE, canUsePreview } from "@/lib/preview";
import type { Profile } from "@/lib/types";

// Route dell'anteprima "Visualizza come" (vedi lib/preview.ts). Sono Route
// Handler e non Server Function: in anteprima il proxy blocca tutte le
// Server Function, ma da qui si deve poter uscire.

export const PREVIEW_COOKIE_OPTIONS = {
  path: "/",
  maxAge: PREVIEW_MAX_AGE,
  sameSite: "lax" as const,
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
};

// Solo richieste partite da una pagina del portale stesso. Si confronta il
// dominio, non il protocollo: dietro l'hosting (Render) il server può vedere
// http anche se il browser usa https.
export function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// Admin MC collegato (null per chiunque altro).
export async function getPreviewActor(): Promise<{ supabase: Awaited<ReturnType<typeof createClient>>; actor: Profile } | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: actor } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!canUsePreview(actor as Profile | null)) return null;
  return { supabase, actor: actor as Profile };
}

// Redirect dopo un POST: 303, così il browser apre la pagina con un GET.
// Indirizzo relativo: dietro l'hosting (Render) il server vede se stesso come
// "localhost", quindi un indirizzo completo porterebbe il browser lì.
export function redirectTo(_request: NextRequest, path: string) {
  return new NextResponse(null, { status: 303, headers: { Location: path } });
}
