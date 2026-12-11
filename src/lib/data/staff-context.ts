import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { readOnlySupabase } from "@/lib/preview";
import { resolvePreviewTarget, type PreviewInfo } from "@/lib/data/preview";
import type { Profile } from "@/lib/types";

/**
 * Contesto dello staff autenticato. In anteprima "Visualizza come" (solo
 * Admin MC, vedi lib/preview.ts) il profilo è quello dell'account staff
 * mostrato, così il pannello ne rispetta i permessi, e il client Supabase è
 * in sola lettura.
 */
export async function getStaffContext(): Promise<{
  supabase: Awaited<ReturnType<typeof createClient>>;
  profile: Profile;
  preview: PreviewInfo | null;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user!.id)
    .maybeSingle();

  if (!profile || profile.role === "client" || !profile.active) {
    redirect("/login");
  }

  const target = await resolvePreviewTarget(supabase, profile as Profile);
  if (target) {
    // Anteprima di un cliente: il pannello staff non fa parte del suo portale.
    if (target.role === "client") redirect("/dashboard");
    return { supabase: readOnlySupabase(supabase), profile: target, preview: { actor: profile as Profile, target } };
  }

  return { supabase, profile: profile as Profile, preview: null };
}

export async function requireOwner(profile: Profile) {
  if (profile.role !== "owner") redirect("/staff");
}

// Per le regole di src/lib/permissions.ts: se non consentito, torna alla home staff.
export function requireAllowed(allowed: boolean) {
  if (!allowed) redirect("/staff");
}
