-- Motivazione obbligatoria, registrata nei Logs (chiave "_reason", vedi
-- 0017), per:
--   * eliminare un documento o una foto/disegno/render del cantiere;
--   * eliminare una registrazione dei tempi;
--   * eliminare una lavorazione o cambiarne lo stato.
--
-- Il portale passa dalle funzioni qui sotto, che impostano la motivazione
-- per la sola transazione. Le funzioni girano con i permessi di chi le
-- chiama: valgono le stesse regole (RLS) di prima, es. lo staff elimina solo
-- le registrazioni dei tempi inserite con il proprio accesso.
--
-- Da eseguire dopo 0021_cartella_fatture.sql. Si può rieseguire senza errori.

-- Difesa sul database: niente eliminazione/modifica senza motivazione.
-- Restano libere la chiave di servizio (auth.uid() nullo) e le operazioni a
-- cascata (pg_trigger_depth() > 1), es. la cancellazione definitiva di un
-- cantiere con tutti i suoi dati.
create or replace function public.require_change_reason()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null
     and pg_trigger_depth() = 1
     and nullif(current_setting('lenuvole.reason', true), '') is null then
    raise exception '%', TG_ARGV[0];
  end if;
  if TG_OP = 'DELETE' then
    return OLD;
  end if;
  return NEW;
end;
$$;

drop trigger if exists require_document_delete_reason on public.documents;
create trigger require_document_delete_reason
  before delete on public.documents
  for each row execute function public.require_change_reason('Per eliminare un documento serve una motivazione.');

drop trigger if exists require_media_delete_reason on public.media;
create trigger require_media_delete_reason
  before delete on public.media
  for each row execute function public.require_change_reason('Per eliminare un file serve una motivazione.');

drop trigger if exists require_time_entry_delete_reason on public.time_entries;
create trigger require_time_entry_delete_reason
  before delete on public.time_entries
  for each row execute function public.require_change_reason('Per eliminare una registrazione serve una motivazione.');

drop trigger if exists require_work_item_change_reason on public.work_items;
create trigger require_work_item_change_reason
  before update or delete on public.work_items
  for each row execute function public.require_change_reason('Per modificare o eliminare una lavorazione serve una motivazione.');

-- Imposta la motivazione per la transazione corrente (la leggono i trigger).
create or replace function public.set_change_reason(p_reason text)
returns void
language plpgsql
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Non autorizzato.';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'La motivazione è obbligatoria.';
  end if;
  perform set_config('lenuvole.reason', left(trim(p_reason), 500), true);
end;
$$;

-- Restituiscono il percorso del file eliminato (null se nulla è stato
-- eliminato), così il portale rimuove dallo storage solo quel file.
create or replace function public.delete_document(p_id uuid, p_reason text)
returns text
language plpgsql
set search_path = public
as $$
declare
  v_path text;
begin
  perform public.set_change_reason(p_reason);
  delete from public.documents where id = p_id returning storage_path into v_path;
  return v_path;
end;
$$;

create or replace function public.delete_media(p_id uuid, p_reason text)
returns text
language plpgsql
set search_path = public
as $$
declare
  v_path text;
begin
  perform public.set_change_reason(p_reason);
  delete from public.media where id = p_id returning storage_path into v_path;
  return v_path;
end;
$$;

create or replace function public.delete_time_entry(p_id uuid, p_reason text)
returns boolean
language plpgsql
set search_path = public
as $$
begin
  perform public.set_change_reason(p_reason);
  delete from public.time_entries where id = p_id;
  return found;
end;
$$;

create or replace function public.delete_work_item(p_id uuid, p_reason text)
returns boolean
language plpgsql
set search_path = public
as $$
begin
  perform public.set_change_reason(p_reason);
  delete from public.work_items where id = p_id;
  return found;
end;
$$;

create or replace function public.update_work_item_status(p_id uuid, p_status public.work_item_status, p_reason text)
returns boolean
language plpgsql
set search_path = public
as $$
begin
  perform public.set_change_reason(p_reason);
  update public.work_items set status = p_status where id = p_id and status <> p_status;
  return found;
end;
$$;

revoke all on function public.set_change_reason(text) from public;
revoke all on function public.delete_document(uuid, text) from public;
revoke all on function public.delete_media(uuid, text) from public;
revoke all on function public.delete_time_entry(uuid, text) from public;
revoke all on function public.delete_work_item(uuid, text) from public;
revoke all on function public.update_work_item_status(uuid, public.work_item_status, text) from public;
grant execute on function public.set_change_reason(text) to authenticated;
grant execute on function public.delete_document(uuid, text) to authenticated;
grant execute on function public.delete_media(uuid, text) to authenticated;
grant execute on function public.delete_time_entry(uuid, text) to authenticated;
grant execute on function public.delete_work_item(uuid, text) to authenticated;
grant execute on function public.update_work_item_status(uuid, public.work_item_status, text) to authenticated;
