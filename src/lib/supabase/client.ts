"use client";

import { createBrowserClient } from "@supabase/ssr";
import { isBrowserPreviewActive, readOnlySupabase } from "@/lib/preview";

// Client Supabase per componenti browser ("use client").
// Usa la anon key: è protetto dalle policy RLS definite in supabase/migrations.
// In anteprima ("Visualizza come", vedi lib/preview.ts) le scritture non
// partono: es. le notifiche del cliente non vengono segnate come lette.
export function createClient() {
  return readOnlySupabase(
    createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    isBrowserPreviewActive,
  );
}
