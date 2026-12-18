-- Behebungen nach der unabhängigen Prüfung vom 18.12.2026.

-- 1. Hilfsaufrufe (Rückfragen, Themensuche, Hook-Check, Karussell, Kommentare, Überarbeiten) zählen gegen ein
--    Tageslimit pro Person. Vorher liessen sie sich ohne Grenze auf Kosten des Firmenschlüssels aufrufen.
create table public.hilfsaufrufe (
  user_id uuid not null references auth.users(id) on delete cascade,
  tag date not null,
  anzahl int not null default 0 check (anzahl >= 0),
  primary key (user_id, tag)
);
alter table public.hilfsaufrufe enable row level security;
revoke all on public.hilfsaufrufe from anon, authenticated;

-- Prüft und zählt in einem Schritt, wie verbrauch_buchen. Gleichzeitige Aufrufe am Limit kommen nicht beide durch.
create function public.hilfe_buchen(p_firma uuid)
returns table(erlaubt boolean, limit_pro_tag int)
language plpgsql security definer set search_path = public as $$
declare
  v_limit constant int := 40;
  v_tag date := (now() at time zone 'Europe/Zurich')::date;
  v_anzahl int;
begin
  if auth.uid() is null or p_firma is distinct from public.meine_firma() then raise exception 'nicht Mitglied dieser Firma'; end if;
  insert into public.hilfsaufrufe as h (user_id, tag, anzahl) values (auth.uid(), v_tag, 1)
  on conflict (user_id, tag) do update set anzahl = h.anzahl + 1 where h.anzahl < v_limit
  returning h.anzahl into v_anzahl;
  delete from public.hilfsaufrufe h where h.user_id = auth.uid() and h.tag < v_tag - 7;
  return query select v_anzahl is not null, v_limit;
end $$;

-- 2. Themen je Suchgebiet ('' heisst: alle Gebiete) und mit einer Unterschrift des Servers. Der Server zeigt nur
--    Listen mit gültiger Unterschrift. Wer an der App vorbei eine Liste schreibt, erreicht damit niemanden.
alter table public.themen add column fokus text not null default '' check (length(fokus) <= 80), add column signatur text;
alter table public.themen drop constraint themen_firma_branche_woche_key;
alter table public.themen add constraint themen_firma_branche_woche_fokus_key unique (firma_id, branche, woche, fokus);

drop function public.themen_speichern(text, date, jsonb, boolean);
create function public.themen_speichern(p_branche text, p_woche date, p_fokus text, p_themen jsonb, p_ohne_suche boolean, p_signatur text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.meine_firma() is null then raise exception 'nicht Mitglied einer Firma'; end if;
  if p_woche is distinct from date_trunc('week', now() at time zone 'Europe/Zurich')::date then raise exception 'nur die laufende Woche'; end if;
  if jsonb_typeof(p_themen) <> 'array' or pg_column_size(p_themen) > 20000 then raise exception 'ungültige Themenliste'; end if;
  -- Eine neue Liste ersetzt die alte. So blockiert eine ungültige Liste nie die Suche für die ganze Woche.
  insert into public.themen (firma_id, branche, woche, fokus, themen, ohne_suche, signatur)
  values (public.meine_firma(), left(p_branche, 80), p_woche, left(coalesce(p_fokus, ''), 80), p_themen, p_ohne_suche, left(p_signatur, 200))
  on conflict (firma_id, branche, woche, fokus) do update set themen = excluded.themen, ohne_suche = excluded.ohne_suche, signatur = excluded.signatur;
end $$;

-- 3. Die direkt schreibbaren Varianten eines Entwurfs bleiben in einer vernünftigen Grösse.
alter table public.entwuerfe add constraint entwuerfe_varianten_groesse check (octet_length(varianten::text) <= 100000) not valid;

-- 4. Eine Überarbeitung, die keinen neuen Text gebracht hat, wird wieder freigegeben.
create function public.ueberarbeitung_zuruecknehmen(p_entwurf uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.entwuerfe e set ueberarbeitungen = e.ueberarbeitungen - 1
  where e.id = p_entwurf and e.user_id = auth.uid() and e.ueberarbeitungen > 0;
end $$;

-- 5. Eigene Entwürfe nur, solange man zur Firma gehört. Vorher las eine entfernte Person sie weiter.
drop policy entwuerfe_selbst on public.entwuerfe;
create policy entwuerfe_selbst on public.entwuerfe for all to authenticated
  using (user_id = auth.uid() and firma_id = public.meine_firma()) with check (user_id = auth.uid() and firma_id = public.meine_firma());

revoke all on function public.hilfe_buchen(uuid), public.themen_speichern(text, date, text, jsonb, boolean, text), public.ueberarbeitung_zuruecknehmen(uuid) from public, anon;
grant execute on function public.hilfe_buchen(uuid), public.themen_speichern(text, date, text, jsonb, boolean, text), public.ueberarbeitung_zuruecknehmen(uuid) to authenticated;
