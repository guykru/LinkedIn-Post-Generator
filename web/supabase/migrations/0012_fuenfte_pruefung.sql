-- Befunde der fünften Prüfung vom 28.12.2026: Der Wochenstart-Autopilot läuft von selbst nur einmal pro Woche und
-- Person, und in einer Firma bekommen nicht mehrere Kollegen dasselbe Thema.

create table public.autopilot_laeufe (
  firma_id uuid not null references public.firmen (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  woche date not null,
  begonnen timestamptz,
  themen jsonb not null default '[]'::jsonb,
  primary key (firma_id, user_id, woche)
);
-- Nur über die beiden Funktionen unten, nie direkt
alter table public.autopilot_laeufe enable row level security;
revoke all on public.autopilot_laeufe from public, anon, authenticated;

-- Nur die laufende Woche in Schweizer Zeit, damit niemand Läufe auf Vorrat anlegt
create function public.autopilot_woche_pruefen(p_woche date) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare
  v_firma uuid := public.meine_firma();
begin
  if v_firma is null then raise exception 'nicht Mitglied einer Firma'; end if;
  if p_woche is distinct from date_trunc('week', now() at time zone 'Europe/Zurich')::date then raise exception 'nicht die laufende Woche'; end if;
  return v_firma;
end $$;
revoke all on function public.autopilot_woche_pruefen(date) from public, anon, authenticated;

-- true, wenn der Autopilot diese Woche noch nicht begonnen hat. Von zwei gleichzeitigen Aufrufen gelingt nur einer.
create function public.autopilot_beginnen(p_woche date) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_firma uuid := public.autopilot_woche_pruefen(p_woche);
begin
  insert into public.autopilot_laeufe as l (firma_id, user_id, woche, begonnen) values (v_firma, auth.uid(), p_woche, now())
  on conflict (firma_id, user_id, woche) do update set begonnen = now() where l.begonnen is null;
  return found;
end $$;
revoke all on function public.autopilot_beginnen(date) from public, anon;
grant execute on function public.autopilot_beginnen(date) to authenticated;

-- Wählt aus der Themenliste [{titel, url}] die ersten freien aus und vergibt sie. Vergeben ist, was der Autopilot
-- diese Woche in der Firma schon genommen hat oder wozu es aus den letzten 30 Tagen einen Entwurf gibt.
-- Liefert die Stellen in der Liste, ab 0.
create function public.autopilot_themen(p_woche date, p_themen jsonb, p_anzahl int) returns int[]
language plpgsql security definer set search_path = public as $$
declare
  v_firma uuid := public.autopilot_woche_pruefen(p_woche);
  v_wahl int[] := '{}';
  v_neu jsonb := '[]'::jsonb;
  v_titel text;
  v_url text;
  i int;
begin
  if jsonb_typeof(p_themen) is distinct from 'array' or jsonb_array_length(p_themen) > 12 or length(p_themen::text) > 20000 then
    raise exception 'ungültige Themen';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_firma::text || p_woche::text, 0));
  for i in 0 .. jsonb_array_length(p_themen) - 1 loop
    exit when cardinality(v_wahl) >= least(coalesce(p_anzahl, 0), 2);
    v_titel := lower(left(btrim(coalesce(p_themen->i->>'titel', '')), 80));
    v_url := nullif(p_themen->i->>'url', '');
    continue when v_titel = ''
      or exists (select 1 from public.autopilot_laeufe l, jsonb_array_elements(l.themen) t
                 where l.firma_id = v_firma and l.woche = p_woche and (t->>'titel' = v_titel or t->>'url' = v_url))
      or exists (select 1 from public.entwuerfe e where e.firma_id = v_firma and e.erstellt > now() - interval '30 days'
                 and (lower(left(btrim(e.titel), 80)) = v_titel or e.quelle->>'url' = v_url));
    v_wahl := v_wahl || i;
    v_neu := v_neu || jsonb_build_array(jsonb_build_object('titel', v_titel, 'url', v_url));
  end loop;
  if cardinality(v_wahl) > 0 then
    insert into public.autopilot_laeufe as l (firma_id, user_id, woche, themen) values (v_firma, auth.uid(), p_woche, v_neu)
    on conflict (firma_id, user_id, woche) do update set themen = l.themen || excluded.themen;
  end if;
  return v_wahl;
end $$;
revoke all on function public.autopilot_themen(date, jsonb, int) from public, anon;
grant execute on function public.autopilot_themen(date, jsonb, int) to authenticated;
