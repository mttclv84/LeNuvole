"use client";

import { useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import { SharedClientDialog } from "@/components/shared-client-dialog";
import type { Profile, Project } from "@/lib/types";
import { updateProjectStatus, type UpdateProjectStatusState } from "../actions";

export function ProjectStatusForm({
  project,
  projectId,
  clients,
  otherProjectsByClient,
}: {
  project: Project;
  projectId: string;
  // Clienti registrati: un cantiere ha un solo cliente, un cliente può averne più d'uno.
  clients: Pick<Profile, "id" | "display_name">[];
  // Altri cantieri (escluso questo) già abbinati a ogni cliente: se si passa a
  // uno di quei clienti si chiede conferma e motivazione (finisce nei Logs).
  otherProjectsByClient: Record<string, string[]>;
}) {
  const [state, formAction, pending] = useActionState<UpdateProjectStatusState, FormData>(
    updateProjectStatus,
    undefined,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const [clientId, setClientId] = useState(project.client_id ?? "");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [reason, setReason] = useState("");

  const clientChanged = !!clientId && clientId !== (project.client_id ?? "");
  const existing = clientChanged ? (otherProjectsByClient[clientId] ?? []) : [];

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
        className="flex flex-col gap-3"
      >
        <input type="hidden" name="project_id" value={projectId} />
        <input type="hidden" name="reason" value={existing.length > 0 ? reason : ""} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="client_id">Cliente</Label>
          <select
            id="client_id"
            name="client_id"
            value={clientId}
            onChange={(e) => {
              setClientId(e.target.value);
              setReason("");
            }}
            className="h-10 w-full rounded-md border border-border bg-card px-3 text-sm sm:w-72"
          >
            {!project.client_id && <option value="">Cliente da aggiungere</option>}
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.display_name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-4">
          {(["green", "orange", "red"] as const).map((light) => (
            <label key={light} className="flex items-center gap-2 text-sm">
              <input type="radio" name="status_light" value={light} defaultChecked={project.status_light === light} />
              {light === "green" ? "Verde · tutto ok" : light === "orange" ? "Arancio · in attesa" : "Rosso · fermo"}
            </label>
          ))}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="status_reason">Motivo (visibile al cliente)</Label>
          <Textarea
            id="status_reason"
            name="status_reason"
            defaultValue={project.status_reason ?? ""}
            placeholder="Es. in attesa di conferma serramenti"
          />
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Salvataggio…" : "Salva"}
          </Button>
          {state?.success && <span className="text-sm text-status-green">Modifiche salvate.</span>}
          {state?.error && <span className="text-sm text-status-red">{state.error}</span>}
        </div>
      </form>

      <SharedClientDialog
        open={dialogOpen}
        clientName={clients.find((c) => c.id === clientId)?.display_name ?? ""}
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
