"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";

export type ReasonActionResult = { error?: string } | void;
type ReasonAction = (formData: FormData) => Promise<ReasonActionResult>;

const MIN_REASON = 3;

// Corpo comune dei popup con motivazione obbligatoria: la motivazione resta
// nei Logs insieme ai dati dell'elemento eliminato o modificato.
function ReasonForm({
  fieldId,
  summary,
  warning,
  placeholder,
  submitLabel,
  action,
  hiddenFields,
  onDone,
}: {
  fieldId: string;
  summary: ReactNode;
  warning?: string;
  placeholder: string;
  submitLabel: string;
  action: ReasonAction;
  hiddenFields: Record<string, string>;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      action={(formData) =>
        startTransition(async () => {
          const result = await action(formData);
          if (result?.error) {
            setError(result.error);
            return;
          }
          onDone();
        })
      }
      className="flex flex-col gap-4"
    >
      {Object.entries(hiddenFields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="text-sm">{summary}</div>
      {warning && <p className="text-xs text-status-red">{warning}</p>}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={fieldId}>Motivazione</Label>
        <Textarea
          id={fieldId}
          name="reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={placeholder}
          maxLength={500}
        />
        <p className="text-xs text-muted-foreground">La motivazione resta registrata nei Logs.</p>
      </div>
      {error && <p className="text-sm text-status-red">{error}</p>}
      <Button type="submit" variant="destructive" disabled={pending || reason.trim().length < MIN_REASON}>
        {pending ? "Attendere…" : submitLabel}
      </Button>
    </form>
  );
}

// Cestino che, invece di eliminare subito, apre un popup di conferma con la
// motivazione obbligatoria.
export function DeleteWithReasonButton({
  id,
  title,
  summary,
  warning,
  placeholder = "Es. caricato per errore",
  action,
  hiddenFields,
  iconClassName = "h-4 w-4",
  className = "rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-status-red",
}: {
  id: string;
  title: string;
  summary: ReactNode;
  warning?: string;
  placeholder?: string;
  action: ReasonAction;
  hiddenFields: Record<string, string>;
  iconClassName?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} aria-label="Elimina" title="Elimina">
        <Trash2 className={iconClassName} />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        {open && (
          <ReasonForm
            fieldId={`delete-reason-${id}`}
            summary={summary}
            warning={warning}
            placeholder={placeholder}
            submitLabel="Elimina"
            action={action}
            hiddenFields={hiddenFields}
            onDone={() => setOpen(false)}
          />
        )}
      </Modal>
    </>
  );
}

// Menu dello stato di una lavorazione: scegliendo un nuovo stato si apre il
// popup con la motivazione; annullando, il menu torna allo stato attuale.
export function StatusWithReasonSelect({
  id,
  itemTitle,
  value,
  options,
  action,
  hiddenFields,
}: {
  id: string;
  itemTitle: string;
  value: string;
  options: { value: string; label: string; optionColor?: string }[];
  action: ReasonAction;
  hiddenFields: Record<string, string>;
}) {
  const [next, setNext] = useState<string | null>(null);
  const shown = next ?? value;
  const currentColor = options.find((o) => o.value === shown)?.optionColor;
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v;

  return (
    <>
      <select
        aria-label="Stato lavorazione"
        value={shown}
        onChange={(e) => setNext(e.target.value === value ? null : e.target.value)}
        className="h-8 rounded-md border border-border bg-card px-2 text-xs"
        style={currentColor ? { backgroundColor: currentColor } : undefined}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} style={o.optionColor ? { backgroundColor: o.optionColor } : undefined}>
            {o.label}
          </option>
        ))}
      </select>
      <Modal open={next !== null} onClose={() => setNext(null)} title="Cambia stato lavorazione">
        {next !== null && (
          <ReasonForm
            fieldId={`status-reason-${id}`}
            summary={
              <>
                <span className="font-medium">{itemTitle}</span>: {labelOf(value)} →{" "}
                <span className="font-semibold">{labelOf(next)}</span>
              </>
            }
            placeholder="Es. il fornitore ha consegnato in ritardo"
            submitLabel="Conferma"
            action={action}
            hiddenFields={{ ...hiddenFields, status: next }}
            onDone={() => setNext(null)}
          />
        )}
      </Modal>
    </>
  );
}
