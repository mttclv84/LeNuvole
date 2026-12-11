import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { readOnlySupabase } from "@/lib/preview";
import { resolvePreviewTarget, type PreviewInfo } from "@/lib/data/preview";
import type { Profile, Project } from "@/lib/types";

// Cantiere scelto dal cliente, se ne ha più d'uno (vedi selectClientProject).
export const CLIENT_PROJECT_COOKIE = "cantiere";

/**
 * Contesto del cliente autenticato: profilo, tutti i suoi cantieri e quello
 * che sta consultando. Un cliente può avere più cantieri: si sceglie con il
 * selettore in alto, ricordato in un cookie; senza scelta valida vale il primo
 * (gli attivi prima dei disattivati, poi i più recenti).
 * Il proxy garantisce già che solo un client attivo con almeno un cantiere
 * arrivi fin qui, ma restiamo difensivi.
 *
 * In anteprima "Visualizza come" (solo Admin MC, vedi lib/preview.ts) il
 * profilo è quello del cliente mostrato e il client Supabase è in sola
 * lettura; le pagine filtrano già tutto per il cantiere del cliente.
 */
export async function getClientContext(): Promise<{
  supabase: Awaited<ReturnType<typeof createClient>>;
  profile: Profile;
  project: Project;
  projects: Project[];
  preview: PreviewInfo | null;
}> {
  const authSupabase = await createClient();
  const {
    data: { user },
  } = await authSupabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: ownProfile } = await authSupabase
    .from("profiles")
    .select("*")
    .eq("id", user!.id)
    .maybeSingle();

  let profile = ownProfile as Profile | null;
  let supabase = authSupabase;
  let preview: PreviewInfo | null = null;

  if (profile && profile.role !== "client") {
    const target = await resolvePreviewTarget(authSupabase, profile);
    if (!target) redirect("/staff");
    // Anteprima di un account staff: il portale cliente non fa parte del suo.
    if (target!.role !== "client") redirect("/staff");
    preview = { actor: profile, target: target! };
    profile = target;
    supabase = readOnlySupabase(authSupabase);
  } else {
    // Password temporanea impostata dallo staff: prima va cambiata.
    if (user!.app_metadata?.must_change_password) redirect("/imposta-password");
  }

  if (!profile || profile.role !== "client") {
    redirect("/login");
  }

  const { data: projectsData } = await supabase
    .from("projects")
    .select("*")
    .eq("client_id", profile!.id)
    .order("is_archived")
    .order("created_at", { ascending: false });

  const projects = (projectsData ?? []) as Project[];
  if (projects.length === 0) redirect("/nessun-cantiere");

  const store = await cookies();
  const chosenId = store.get(CLIENT_PROJECT_COOKIE)?.value;
  const project = projects.find((p) => p.id === chosenId) ?? projects[0];

  return { supabase, profile: profile!, project, projects, preview };
}
