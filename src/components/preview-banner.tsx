"use client";

import { useEffect, useState } from "react";
import { Eye, LogOut } from "lucide-react";
import { PREVIEW_READ_ONLY_MESSAGE, setBrowserPreviewActive } from "@/lib/preview";

// Fascia fissa dell'anteprima "Visualizza come" (solo Admin MC). La rendono
// i layout solo dopo i controlli sul server. Oltre a ricordare in che
// modalità si è:
//  * rende di sola lettura il client Supabase del browser (lib/preview.ts);
//  * ferma l'invio di qualsiasi form del portale, tranne quelli verso
//    /anteprima/* (uscita, scelta del cantiere). Il proxy comunque rifiuta
//    tutte le Server Function: qui si evita solo un errore a schermo.
export function PreviewBanner({
  targetName,
  targetRoleLabel,
  returnPath,
}: {
  targetName: string;
  targetRoleLabel: string;
  returnPath: "/staff/utenti" | "/staff/clienti";
}) {
  // Impostato già durante il render, prima che gli altri componenti della
  // pagina possano scrivere (es. notifiche segnate come lette all'apertura).
  setBrowserPreviewActive(true);

  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    function onSubmit(event: SubmitEvent) {
      const form = event.target as HTMLFormElement | null;
      const action = form?.getAttribute("action") ?? "";
      if (action.startsWith("/anteprima/")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setBlocked(true);
    }
    window.addEventListener("submit", onSubmit, true);
    return () => window.removeEventListener("submit", onSubmit, true);
  }, []);

  useEffect(() => {
    if (!blocked) return;
    const timer = window.setTimeout(() => setBlocked(false), 4000);
    return () => window.clearTimeout(timer);
  }, [blocked]);

  return (
    <div className="border-b border-status-orange/40 bg-status-orange/15 px-4 py-2 text-sm sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2">
          <Eye className="h-4 w-4 shrink-0 text-status-orange" />
          <span>
            Anteprima come <span className="font-semibold">{targetName}</span> ({targetRoleLabel}) · sola lettura
          </span>
        </p>
        <form action="/anteprima/esci" method="post">
          <input type="hidden" name="ritorno" value={returnPath} />
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-md border border-status-orange/50 bg-card px-3 py-1 text-xs font-medium hover:bg-muted"
          >
            <LogOut className="h-3.5 w-3.5" /> Esci dall&apos;anteprima
          </button>
        </form>
      </div>
      {blocked && (
        <p
          role="status"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-sm rounded-md border border-status-red/40 bg-card px-4 py-3 text-center text-sm font-medium text-status-red shadow-elev-3"
        >
          {PREVIEW_READ_ONLY_MESSAGE}
        </p>
      )}
    </div>
  );
}
