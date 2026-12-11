"use client";

import { useActionState, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { SharedClientDialog } from "@/components/shared-client-dialog";
import { createProject, type CreateProjectState } from "./actions";

// "Nuovo cantiere". Se il cliente scelto è già abbinato ad altri cantieri,
// prima di crearlo si chiede conferma e poi la motivazione, che resta nei
// Logs (il server la richiede comunque in quel caso).
export function NewProjectForm({
  clients,
  projectsByClient,
}: {
  clients: { id: string; name: string }[];
  // Cantieri già abbinati a ogni cliente (nome, "(disattivato)" se archiviato).
  projectsByClient: Record<string, string[]>;
}) {
  const [state, formAction, pending] = useActionState<CreateProjectState, FormData>(createProject, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const [clientId, setClientId] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [reason, setReason] = useState("");

  const existing = projectsByClient[clientId] ?? [];

  return (
    <>
      <form
        ref={formRef}
        action={formAction}
        onSubmit={(e) => {
          if (existing.length > 0 && !confirmed.current) {
            e.preventDefault();
            setDialogOpen(true);
            return;
          }
          confirmed.current = false;
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="client_label">Nome cantiere</Label>
          <Input id="client_label" name="client_label" placeholder="es. CASA BIZZOTTO" required className="w-56" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="client_id">Nome cliente</Label>
          <select
            id="client_id"
            name="client_id"
            required
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="h-10 w-56 rounded-md border border-border bg-card px-3 text-sm"
          >
            <option value="">Seleziona…</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="contract_signed_date">Data firma contratto</Label>
          <Input id="contract_signed_date" name="contract_signed_date" type="date" className="w-44" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="work_start_date">Data inizio lavori</Label>
          <Input id="work_start_date" name="work_start_date" type="date" className="w-44" />
        </div>
        <input type="hidden" name="reason" value={reason} />
        <Button type="submit" disabled={pending}>
          <Plus className="h-4 w-4" /> {pending ? "Creazione…" : "Crea"}
        </Button>
      </form>
      {state?.error && <p className="mt-2 text-sm text-status-red">{state.error}</p>}

      <SharedClientDialog
        open={dialogOpen}
        clientName={clients.find((c) => c.id === clientId)?.name ?? ""}
        existingProjects={existing}
        reason={reason}
        onReasonChange={setReason}
        onCancel={() => {
          setDialogOpen(false);
          setReason("");
        }}
        onConfirm={() => {
          setDialogOpen(false);
          confirmed.current = true;
          formRef.current?.requestSubmit();
        }}
      />
    </>
  );
}
