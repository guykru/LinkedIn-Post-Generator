-- Wer ein neues Konto anlegen darf. Ohne diese Prüfung konnte sich jede Person mit einer E-Mail-Adresse anmelden
-- und eine eigene Firma anlegen. Die Funktion wird von Supabase vor dem Anlegen eines Kontos aufgerufen
-- («Before User Created Hook»). Einschalten: siehe docs/betrieb.md.

-- Domains, deren Adressen sich ohne Einladung anmelden dürfen. Pflege nur direkt in der Datenbank.
create table public.registrierung_domains (domain text primary key check (domain = lower(domain) and domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'));
alter table public.registrierung_domains enable row level security;
revoke all on public.registrierung_domains from anon, authenticated;

create function public.registrierung_pruefen(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(event->'user'->>'email', ''));
begin
  -- Ganz am Anfang gibt es noch keine Firma: Die erste Person legt sie an
  if not exists (select 1 from public.firmen) then return '{}'::jsonb; end if;
  if v_email <> '' and exists (select 1 from public.einladungen where lower(email) = v_email and eingeloest is null) then return '{}'::jsonb; end if;
  if v_email <> '' and exists (select 1 from public.registrierung_domains where domain = split_part(v_email, '@', 2)) then return '{}'::jsonb; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403,
    'message', 'Für diese Adresse gibt es keine Einladung. Bitte den Verwalter deiner Firma, dich einzuladen.'));
end $$;

revoke all on function public.registrierung_pruefen(jsonb) from public, anon, authenticated;
grant execute on function public.registrierung_pruefen(jsonb) to supabase_auth_admin;
