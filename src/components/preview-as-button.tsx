import { Eye } from "lucide-react";

// "Visualizza come": apre l'anteprima in sola lettura del portale di quel
// profilo (vedi lib/preview.ts). Va mostrato solo ad Admin MC; la route
// /anteprima/avvia lo verifica comunque.
export function PreviewAsButton({ profileId, name }: { profileId: string; name: string }) {
  return (
    <form action="/anteprima/avvia" method="post">
      <input type="hidden" name="profile_id" value={profileId} />
      <button
        type="submit"
        title={`Vedi il portale come lo vede ${name} (sola lettura)`}
        className="flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted"
      >
        <Eye className="h-3.5 w-3.5" /> Visualizza come
      </button>
    </form>
  );
}
