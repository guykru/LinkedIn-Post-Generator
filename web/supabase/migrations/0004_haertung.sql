-- Härtung nach der Prüfung des Zweigs. Leitgedanke: Wer mit dem eigenen Zugang direkt gegen die Datenbank
-- arbeitet, an der App vorbei, darf dadurch nichts gewinnen.

-- 1. Buchungen: Eine Rücknahme geht nur mit der Kennung der Buchung, die allein der Server kennt.
create table public.buchungen (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  firma_id uuid not null references public.firmen(id) on delete cascade,
  monat date not null,
  eingeloest boolean not null default false,
  erstellt timestamptz not null default now()
);
create index buchungen_user on public.buchungen (user_id, erstellt);
alter table public.buchungen enable row level security;
revoke all on public.buchungen from anon, authenticated;

drop function public.verbrauch_buchen(uuid);
create function public.verbrauch_buchen(p_firma uuid)
returns table(erlaubt boolean, posts int, limit_pro_person int, buchung uuid)
language plpgsql security definer set search_path = public as $$
declare
  v_limit int;
  v_posts int;
  v_buchung uuid;
  v_monat date := date_trunc('month', now() at time zone 'Europe/Zurich')::date;
begin
  if auth.uid() is null or p_firma is distinct from public.meine_firma() then raise exception 'nicht Mitglied dieser Firma'; end if;
  select coalesce((select s.limit_pro_person from public.firmenschluessel s where s.firma_id = p_firma), 30) into v_limit;
  insert into public.verbrauch as v (user_id, firma_id, monat, posts) values (auth.uid(), p_firma, v_monat, 1)
  on conflict (user_id, monat) do update set posts = v.posts + 1, firma_id = excluded.firma_id where v.posts < v_limit
  returning v.posts into v_posts;
  if v_posts is not null then
    delete from public.buchungen b where b.user_id = auth.uid() and b.erstellt < now() - interval '2 days';
    insert into public.buchungen (user_id, firma_id, monat) values (auth.uid(), p_firma, v_monat) returning id into v_buchung;
    return query select true, v_posts, v_limit, v_buchung;
  else
    select v.posts into v_posts from public.verbrauch v where v.user_id = auth.uid() and v.monat = v_monat;
    return query select false, coalesce(v_posts, 0), v_limit, null::uuid;
  end if;
end $$;

drop function public.verbrauch_zuruecknehmen(uuid);
-- Nimmt genau eine eigene, noch nicht eingelöste, frische Buchung zurück.
create function public.verbrauch_zuruecknehmen(p_buchung uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  b record;
begin
  delete from public.buchungen x
  where x.id = p_buchung and x.user_id = auth.uid() and not x.eingeloest and x.erstellt > now() - interval '15 minutes'
  returning x.user_id, x.monat into b;
  if not found then return; end if;
  update public.verbrauch v set posts = v.posts - 1 where v.user_id = b.user_id and v.monat = b.monat and v.posts > 0;
end $$;

-- 2. Entwürfe entstehen nur aus einer Buchung. Direkt schreibbar bleibt allein der Text der Varianten.
revoke insert, update on public.entwuerfe from authenticated;
grant update (varianten) on public.entwuerfe to authenticated;
alter table public.entwuerfe add constraint entwuerfe_ueberarbeitungen_grenze check (ueberarbeitungen between 0 and 5);

create function public.entwurf_speichern(p_buchung uuid, p_titel text, p_ton text, p_varianten jsonb, p_pruefen jsonb, p_quelle jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  b record;
  neu uuid;
begin
  update public.buchungen x set eingeloest = true
  where x.id = p_buchung and x.user_id = auth.uid() and not x.eingeloest
  returning x.firma_id into b;
  if not found then raise exception 'keine gültige Buchung'; end if;
  if jsonb_typeof(p_varianten) <> 'array' or pg_column_size(p_varianten) > 60000 or pg_column_size(coalesce(p_pruefen, '[]'::jsonb)) > 20000 then
    raise exception 'ungültiger Entwurf';
  end if;
  insert into public.entwuerfe (user_id, firma_id, titel, ton, varianten, pruefen, quelle)
  values (auth.uid(), b.firma_id, left(coalesce(p_titel, ''), 200), left(coalesce(p_ton, ''), 40), p_varianten, coalesce(p_pruefen, '[]'::jsonb), p_quelle)
  returning id into neu;
  return neu;
end $$;

-- Zählt eine Überarbeitung, bevor die KI gerufen wird. Höchstens fünf je Entwurf, auch bei gleichzeitigen Anfragen.
create function public.ueberarbeitung_zaehlen(p_entwurf uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.entwuerfe e set ueberarbeitungen = e.ueberarbeitungen + 1
  where e.id = p_entwurf and e.user_id = auth.uid() and e.ueberarbeitungen < 5;
  return found;
end $$;

-- 3. Themen nur für die laufende Woche (Montag, Schweizer Zeit).
create or replace function public.themen_speichern(p_branche text, p_woche date, p_themen jsonb, p_ohne_suche boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.meine_firma() is null then raise exception 'nicht Mitglied einer Firma'; end if;
  if p_woche is distinct from date_trunc('week', now() at time zone 'Europe/Zurich')::date then raise exception 'nur die laufende Woche'; end if;
  if jsonb_typeof(p_themen) <> 'array' or pg_column_size(p_themen) > 20000 then raise exception 'ungültige Themenliste'; end if;
  insert into public.themen (firma_id, branche, woche, themen, ohne_suche)
  values (public.meine_firma(), left(p_branche, 80), p_woche, p_themen, p_ohne_suche)
  on conflict (firma_id, branche, woche) do nothing;
end $$;

-- 4. Einladungen gelten nur für bestätigte Adressen, und man kann eine Firma wieder verlassen.
create or replace function public.einladung_einloesen() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  meine_email text;
  e record;
begin
  if auth.uid() is null then raise exception 'nicht angemeldet'; end if;
  if exists (select 1 from public.mitglieder where user_id = auth.uid()) then return public.meine_firma(); end if;
  select lower(email) into meine_email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if meine_email is null then return null; end if;
  select * into e from public.einladungen
    where lower(email) = meine_email and eingeloest is null order by erstellt limit 1 for update;
  if not found then return null; end if;
  insert into public.mitglieder (firma_id, user_id, rolle) values (e.firma_id, auth.uid(), e.rolle);
  insert into public.personen (user_id) values (auth.uid()) on conflict do nothing;
  update public.einladungen set eingeloest = now() where id = e.id;
  return e.firma_id;
end $$;

create function public.firma_verlassen() returns void
language plpgsql security definer set search_path = public as $$
declare
  m record;
begin
  select * into m from public.mitglieder where user_id = auth.uid() for update;
  if not found then return; end if;
  if m.rolle = 'verwalter' and not exists (
    select 1 from public.mitglieder x where x.firma_id = m.firma_id and x.rolle = 'verwalter' and x.user_id <> auth.uid()
  ) then
    raise exception 'der letzte Verwalter kann die Firma nicht verlassen';
  end if;
  delete from public.entwuerfe where user_id = auth.uid() and firma_id = m.firma_id;
  delete from public.mitglieder where user_id = auth.uid();
end $$;

revoke all on function public.verbrauch_buchen(uuid), public.verbrauch_zuruecknehmen(uuid), public.entwurf_speichern(uuid, text, text, jsonb, jsonb, jsonb),
  public.ueberarbeitung_zaehlen(uuid), public.firma_verlassen() from public, anon;
grant execute on function public.verbrauch_buchen(uuid), public.verbrauch_zuruecknehmen(uuid), public.entwurf_speichern(uuid, text, text, jsonb, jsonb, jsonb),
  public.ueberarbeitung_zaehlen(uuid), public.firma_verlassen() to authenticated;
