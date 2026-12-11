"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

export const SHARED_CLIENT_MIN_REASON = 3;

// Popup "Cliente già abbinato ad un altro cantiere. Procedo comunque?": con
// "Sì" si chiede la motivazione, che il form invia (campo "reason") e che
// finisce nei Logs. Usato nella creazione di un cantiere e nel cambio cliente
// di un cantiere esistente.
export function SharedClientDialog({
  open,
  clientName,
  existingProjects,
  reason,
  onReasonChange,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  clientName: string;
  existingProjects: string[];
  reason: string;
  onReasonChange: (value: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [askReason, setAskReason] = useState(false);
  const valid = reason.trim().length >= SHARED_CLIENT_MIN_REASON;

  function cancel() {
    setAskReason(false);
    onCancel();
  }

  return (
    <Modal open={open} onClose={cancel} title="Cliente già abbinato">
      {!askReason ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm">Cliente già abbinato ad un altro cantiere. Procedo comunque?</p>
          <div className="rounded-md bg-muted px-3 py-2 text-sm">
            <p className="font-medium">{clientName}</p>
            <p className="text-xs text-muted-foreground">
              {existingProjects.length > 1 ? "Cantieri attuali" : "Cantiere attuale"}: {existingProjects.join(", ")}
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={cancel}>
              No
            </Button>
            <Button type="button" onClick={() => setAskReason(true)}>
              Sì
            </Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            setAskReason(false);
            onConfirm();
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="shared-client-reason">Motivazione</Label>
            <Textarea
              id="shared-client-reason"
              required
              autoFocus
              maxLength={500}
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder="Es. secondo immobile dello stesso cliente"
            />
            <p className="text-xs text-muted-foreground">La motivazione resta registrata nei Logs.</p>
          </div>
          <Button type="submit" disabled={!valid}>
            Conferma
          </Button>
        </form>
      )}
    </Modal>
  );
}
