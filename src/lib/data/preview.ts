import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PREVIEW_COOKIE, canUsePreview, isPreviewableRole } from "@/lib/preview";
import type { Profile } from "@/lib/types";

// Anteprima in corso: chi guarda (Admin MC) e il profilo mostrato.
export type PreviewInfo = { actor: Profile; target: Profile };

/**
 * Profilo mostrato in anteprima, se l'utente collegato è Admin MC e ha
 * un'anteprima aperta (cookie). Per chiunque altro il cookie viene ignorato.
 */
export async function resolvePreviewTarget(supabase: SupabaseClient, actor: Profile): Promise<Profile | null> {
  if (!canUsePreview(actor)) return null;
  const targetId = (await cookies()).get(PREVIEW_COOKIE)?.value;
  if (!targetId || targetId === actor.id) return null;

  const { data } = await supabase.from("profiles").select("*").eq("id", targetId).maybeSingle();
  if (!data || !isPreviewableRole(data.role)) return null;
  return data as Profile;
}
