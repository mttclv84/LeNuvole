import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ConfirmWordDialog } from "@/components/confirm-word-dialog";
import { PreviewAsButton } from "@/components/preview-as-button";
import { getStaffContext, requireAllowed } from "@/lib/data/staff-context";
import { withEmails } from "@/lib/data/backfill-emails";
import { permissions } from "@/lib/permissions";
import { canUsePreview } from "@/lib/preview";
import { ROLE_LABEL, type Profile } from "@/lib/types";
import { CreateAccountForm } from "./create-account-form";
import { EditAccountModal } from "./edit-account-modal";
import { deleteAccount, resetCashflowPin, toggleActive } from "./actions";

export default async function UtentiPage() {
  const { supabase, profile } = await getStaffContext();
  requireAllowed(permissions.accessUsersPage(profile.role));

  const { data } = await supabase
    .from("profiles")
    .select("*")
    .in("role", ["owner", "staff"])
    .order("role")
    .order("display_name");
  const profiles = await withEmails((data ?? []) as Profile[]);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">
        Qui si registra chi può accedere al pannello Le Nuvole. Per l&apos;anagrafica clienti vai su
        &quot;Clienti&quot;.
      </p>

      <Card>
        <CardHeader>
          <CardTitle>Nuovo account Staff</CardTitle>
        </CardHeader>
        <CardContent>
          <CreateAccountForm />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Staff Le Nuvole</CardTitle>
        </CardHeader>
        <CardContent>
          <UserList profiles={profiles} currentProfileId={profile.id} canPreview={canUsePreview(profile)} />
        </CardContent>
      </Card>
    </div>
  );
}

function UserList({
  profiles,
  currentProfileId,
  canPreview,
}: {
  profiles: Profile[];
  currentProfileId: string;
  canPreview: boolean;
}) {
  if (profiles.length === 0) {
    return <p className="text-sm text-muted-foreground">Nessun utente.</p>;
  }
  return (
    <ul className="flex flex-col divide-y divide-border">
      {profiles.map((p) => {
        const isMe = p.id === currentProfileId;
        return (
          <li key={p.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div>
              <p className="text-sm font-medium">
                {p.display_name}
                {isMe && <span className="ml-1 text-xs text-muted-foreground">(tu)</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                {ROLE_LABEL[p.role]}
                {p.email && ` · ${p.email}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={p.active ? "green" : "red"}>{p.active ? "Attivo" : "Disattivato"}</Badge>
              {canPreview && p.role === "staff" && <PreviewAsButton profileId={p.id} name={p.display_name} />}
              <EditAccountModal account={p} />
              {!isMe && (
                <form action={toggleActive}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="active" value={(!p.active).toString()} />
                  <button type="submit" className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted">
                    {p.active ? "Disattiva" : "Riattiva"}
                  </button>
                </form>
              )}
              {!isMe && p.role === "owner" && (
                <ConfirmWordDialog
                  triggerLabel="Reimposta PIN Cashflow"
                  triggerClassName="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted"
                  title="Reimposta PIN Cashflow"
                  description={`Il PIN Cashflow di ${p.display_name} verrà cancellato: al prossimo accesso a Cashflow dovrà sceglierne uno nuovo. Usalo solo se ha dimenticato il suo PIN.`}
                  word="REIMPOSTA"
                  action={resetCashflowPin}
                  hiddenFields={{ id: p.id }}
                />
              )}
              {!isMe && p.role === "staff" && (
                <ConfirmWordDialog
                  triggerLabel="Elimina"
                  triggerClassName="rounded-md border border-status-red px-2.5 py-1 text-xs text-status-red hover:bg-status-red/10"
                  title="Elimina account"
                  description={`L'account di ${p.display_name} verrà eliminato per sempre, insieme ai suoi tempi registrati e ai messaggi scritti nelle chat dei cantieri. Per un collega che non usa più il portale è meglio "Disattiva".`}
                  word="ELIMINA"
                  action={deleteAccount}
                  hiddenFields={{ id: p.id }}
                />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
