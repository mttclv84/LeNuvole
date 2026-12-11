-- Motivazione obbligatoria, visibile nei Logs, per:
--   * l'inserimento manuale di un tempo (Tempi): la nota diventa la
--     motivazione e non può essere vuota (le voci del timer non cambiano);
--   * la modifica delle ore previste (Timing) già salvate, che fa solo il
--     Super User. Il primo salvataggio non la richiede.
--
-- Usa la motivazione per transazione di 0022 (set_change_reason,
-- require_change_reason) e la chiave "_reason" dei Logs di 0017.
--
-- Da eseguire dopo 0023_pin_cashflow.sql. Si può rieseguire senza errori.

-- Tempi: inserimento manuale senza motivazione rifiutato (solo nuove voci;
-- quelle già registrate restano come sono).
create or replace function public.require_manual_time_note()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null
     and NEW.source = 'manual'
     and length(trim(coalesce(NEW.note, ''))) < 3 then
    raise exception 'Per inserire un tempo a mano serve la motivazione.';
  end if;
  return NEW;
end;
$$;

drop trigger if exists require_manual_time_note on public.time_entries;
create trigger require_manual_time_note
  before insert on public.time_entries
  for each row execute function public.require_manual_time_note();

-- Timing: le ore già salvate si modificano solo con una motivazione.
drop trigger if exists require_project_timing_change_reason on public.project_timing;
create trigger require_project_timing_change_reason
  before update on public.project_timing
  for each row execute function public.require_change_reason('Per modificare le ore previste serve una motivazione.');

-- Modifica delle ore previste con motivazione. Gira con i permessi di chi la
-- chiama: la policy lascia modificare solo il Super User.
create or replace function public.update_project_timing(
  p_project_id uuid,
  p_design integer,
  p_quoting integer,
  p_site integer,
  p_reason text
)
returns boolean
language plpgsql
set search_path = public
as $$
begin
  perform public.set_change_reason(p_reason);
  update public.project_timing
     set est_design_h = p_design,
         est_quoting_h = p_quoting,
         est_site_h = p_site,
         saved_by = auth.uid(),
         saved_at = now()
   where project_id = p_project_id;
  return found;
end;
$$;

revoke all on function public.update_project_timing(uuid, integer, integer, integer, text) from public, anon;
grant execute on function public.update_project_timing(uuid, integer, integer, integer, text) to authenticated;
