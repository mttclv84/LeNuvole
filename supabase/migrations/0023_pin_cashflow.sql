-- PIN di 6 cifre per entrare in Cashflow: uno per ogni Super User.
--
--  * Il PIN si salva cifrato (bcrypt, pgcrypto): nessuno può leggerlo, nemmeno
--    dal database.
--  * La tabella non è accessibile direttamente: si usa solo con le funzioni
--    qui sotto, che agiscono sempre sul Super User collegato.
--  * 5 PIN sbagliati di fila bloccano i tentativi per 15 minuti.
--  * Un Super User che dimentica il PIN se lo fa reimpostare dall'altro (non
--    può farlo da solo: chi gli rubasse la sessione potrebbe aggirarlo).
--  * Lo sblocco dura 30 minuti di inattività: lo gestisce il portale con un
--    cookie firmato, non il database.
--
-- Da eseguire dopo 0022_motivazione_eliminazioni_modifiche.sql.
-- Si può rieseguire senza errori.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.cashflow_pins (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  pin_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- RLS attiva e nessuna policy: nessun accesso diretto alla tabella.
alter table public.cashflow_pins enable row level security;
revoke all on public.cashflow_pins from anon, authenticated;

-- Stato del PIN del Super User collegato: 'none' | 'set' | 'locked'.
create or replace function public.cashflow_pin_status()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.cashflow_pins;
begin
  if not public.is_owner() then
    raise exception 'Non autorizzato.';
  end if;
  select * into v_row from public.cashflow_pins where profile_id = auth.uid();
  if not found then
    return 'none';
  end if;
  if v_row.locked_until is not null and v_row.locked_until > now() then
    return 'locked';
  end if;
  return 'set';
end;
$$;

-- Registra un PIN sbagliato; restituisce 'locked' se scatta il blocco.
create or replace function public.cashflow_pin_register_failure(p_profile_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_attempts integer;
begin
  update public.cashflow_pins
     set failed_attempts = failed_attempts + 1
   where profile_id = p_profile_id
   returning failed_attempts into v_attempts;
  if v_attempts >= 5 then
    update public.cashflow_pins
       set failed_attempts = 0, locked_until = now() + interval '15 minutes'
     where profile_id = p_profile_id;
    return 'locked';
  end if;
  return 'wrong';
end;
$$;

revoke all on function public.cashflow_pin_register_failure(uuid) from public, anon, authenticated;

-- Verifica il PIN: 'ok' | 'wrong' | 'locked' | 'none'.
create or replace function public.verify_cashflow_pin(p_pin text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.cashflow_pins;
begin
  if not public.is_owner() then
    raise exception 'Non autorizzato.';
  end if;
  select * into v_row from public.cashflow_pins where profile_id = auth.uid() for update;
  if not found then
    return 'none';
  end if;
  if v_row.locked_until is not null and v_row.locked_until > now() then
    return 'locked';
  end if;
  if p_pin is null or crypt(p_pin, v_row.pin_hash) <> v_row.pin_hash then
    return public.cashflow_pin_register_failure(v_row.profile_id);
  end if;
  update public.cashflow_pins
     set failed_attempts = 0, locked_until = null
   where profile_id = v_row.profile_id;
  return 'ok';
end;
$$;

-- Imposta il PIN (primo accesso) o lo cambia (serve quello attuale):
-- 'ok' | 'invalid' | 'wrong' | 'locked'.
create or replace function public.set_cashflow_pin(p_new text, p_current text default null)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.cashflow_pins;
begin
  if not public.is_owner() then
    raise exception 'Non autorizzato.';
  end if;
  if p_new is null or p_new !~ '^[0-9]{6}$' then
    return 'invalid';
  end if;

  select * into v_row from public.cashflow_pins where profile_id = auth.uid() for update;
  if found then
    if v_row.locked_until is not null and v_row.locked_until > now() then
      return 'locked';
    end if;
    if p_current is null or crypt(p_current, v_row.pin_hash) <> v_row.pin_hash then
      return public.cashflow_pin_register_failure(v_row.profile_id);
    end if;
    update public.cashflow_pins
       set pin_hash = crypt(p_new, gen_salt('bf')), failed_attempts = 0, locked_until = null, updated_at = now()
     where profile_id = v_row.profile_id;
  else
    insert into public.cashflow_pins (profile_id, pin_hash)
    values (auth.uid(), crypt(p_new, gen_salt('bf')));
  end if;
  return 'ok';
end;
$$;

-- Reimposta (cancella) il PIN di un altro Super User, che ne sceglierà uno
-- nuovo al prossimo accesso a Cashflow. Restituisce true se c'era un PIN.
create or replace function public.reset_cashflow_pin(p_profile_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.is_owner() then
    raise exception 'Non autorizzato.';
  end if;
  if p_profile_id = auth.uid() then
    raise exception 'Il proprio PIN lo reimposta l''altro Super User.';
  end if;
  delete from public.cashflow_pins where profile_id = p_profile_id;
  return found;
end;
$$;

revoke all on function public.cashflow_pin_status() from public, anon;
revoke all on function public.verify_cashflow_pin(text) from public, anon;
revoke all on function public.set_cashflow_pin(text, text) from public, anon;
revoke all on function public.reset_cashflow_pin(uuid) from public, anon;
grant execute on function public.cashflow_pin_status() to authenticated;
grant execute on function public.verify_cashflow_pin(text) to authenticated;
grant execute on function public.set_cashflow_pin(text, text) to authenticated;
grant execute on function public.reset_cashflow_pin(uuid) to authenticated;
