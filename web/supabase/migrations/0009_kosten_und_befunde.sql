-- Kosten der KI, einstellbare Grenzen und weitere Behebungen nach der Prüfung vom 18.12.2026.
-- (Die Nummer 0008 ist schon für die Registrierung vergeben.)

-- 1. Kostenrahmen pro Firma: Monatsbudget in USD und Tageslimit der Hilfsaufrufe pro Person. Beides setzt der Verwalter.
--    Dazu das Schloss für die Themenliste (Punkt 4): nur der Hash eines Werts, den allein der Server kennt.
alter table public.firmenschluessel
  add column budget_usd numeric(10, 2) not null default 50 check (budget_usd between 1 and 100000),
  add column hilfen_pro_tag int not null default 40 check (hilfen_pro_tag between 1 and 1000),
  add column themen_schloss text;

-- Geschätzte Kosten pro Firma, Person und Monat, aus Tokens und Listenpreisen. Massgebend bleibt die Abrechnung bei Anthropic.
create table public.kosten (
  firma_id uuid not null references public.firmen(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  monat date not null,
  usd numeric(14, 6) not null default 0 check (usd >= 0),
  eingabe bigint not null default 0 check (eingabe >= 0),
  ausgabe bigint not null default 0 check (ausgabe >= 0),
  suchen int not null default 0 check (suchen >= 0),
  aufrufe int not null default 0 check (aufrufe >= 0),
  primary key (firma_id, user_id, monat)
);
alter table public.kosten enable row level security;
revoke all on public.kosten from anon, authenticated;

-- Bucht die Kosten eines Aufrufs an die KI. Nur für die eigene Firma, nie negativ, und je Aufruf höchstens,
-- was ein einzelner Aufruf mit allen Fortsetzungen überhaupt kosten kann.
create function public.kosten_buchen(p_firma uuid, p_eingabe bigint, p_ausgabe bigint, p_suchen int, p_usd numeric) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_monat date := date_trunc('month', now() at time zone 'Europe/Zurich')::date;
begin
  if auth.uid() is null or p_firma is distinct from public.meine_firma() then raise exception 'nicht Mitglied dieser Firma'; end if;
  if p_eingabe is null or p_ausgabe is null or p_suchen is null or p_usd is null
     or p_eingabe < 0 or p_ausgabe < 0 or p_suchen < 0 or p_usd < 0
     or p_eingabe > 10000000 or p_ausgabe > 1000000 or p_suchen > 100 or p_usd > 200 then
    raise exception 'unplausible Kosten';
  end if;
  if p_eingabe = 0 and p_ausgabe = 0 and p_suchen = 0 and p_usd = 0 then return; end if;
  insert into public.kosten as k (firma_id, user_id, monat, usd, eingabe, ausgabe, suchen, aufrufe)
  values (p_firma, auth.uid(), v_monat, p_usd, p_eingabe, p_ausgabe, p_suchen, 1)
  on conflict (firma_id, user_id, monat) do update set
    usd = k.usd + excluded.usd, eingabe = k.eingabe + excluded.eingabe, ausgabe = k.ausgabe + excluded.ausgabe,
    suchen = k.suchen + excluded.suchen, aufrufe = k.aufrufe + 1;
end $$;

-- Ist das Monatsbudget der eigenen Firma erreicht? Der Server fragt vor jedem Aufruf an die KI.
create function public.budget_pruefen(p_firma uuid) returns table(erreicht boolean, budget_usd numeric)
language plpgsql stable security definer set search_path = public as $$
declare
  v_budget numeric;
  v_kosten numeric;
begin
  if auth.uid() is null or p_firma is distinct from public.meine_firma() then raise exception 'nicht Mitglied dieser Firma'; end if;
  select coalesce((select s.budget_usd from public.firmenschluessel s where s.firma_id = p_firma), 50) into v_budget;
  select coalesce(sum(k.usd), 0) into v_kosten from public.kosten k
  where k.firma_id = p_firma and k.monat = date_trunc('month', now() at time zone 'Europe/Zurich')::date;
  return query select v_kosten >= v_budget, v_budget;
end $$;

-- Kosten der Firma im laufenden Monat und der Kostenrahmen, nur für Verwalter.
create function public.firma_kosten() returns table(kosten_usd numeric, budget_usd numeric, hilfen_pro_tag int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.bin_verwalter() then raise exception 'nur für Verwalter'; end if;
  return query select
    coalesce((select sum(k.usd) from public.kosten k where k.firma_id = public.meine_firma()
      and k.monat = date_trunc('month', now() at time zone 'Europe/Zurich')::date), 0)::numeric,
    coalesce((select s.budget_usd from public.firmenschluessel s where s.firma_id = public.meine_firma()), 50)::numeric,
    coalesce((select s.hilfen_pro_tag from public.firmenschluessel s where s.firma_id = public.meine_firma()), 40);
end $$;

create function public.kostenrahmen_setzen(p_budget numeric, p_hilfen int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.bin_verwalter() then raise exception 'nur für Verwalter'; end if;
  if p_budget is null or p_budget < 1 or p_budget > 100000 then raise exception 'Budget muss zwischen 1 und 100000 USD liegen'; end if;
  if p_hilfen is null or p_hilfen < 1 or p_hilfen > 1000 then raise exception 'Tageslimit muss zwischen 1 und 1000 liegen'; end if;
  insert into public.firmenschluessel (firma_id, budget_usd, hilfen_pro_tag) values (public.meine_firma(), round(p_budget, 2), p_hilfen)
  on conflict (firma_id) do update set budget_usd = excluded.budget_usd, hilfen_pro_tag = excluded.hilfen_pro_tag;
end $$;

-- Das Tageslimit der Hilfsaufrufe kommt jetzt aus dem Kostenrahmen der Firma.
create or replace function public.hilfe_buchen(p_firma uuid)
returns table(erlaubt boolean, limit_pro_tag int)
language plpgsql security definer set search_path = public as $$
declare
  v_limit int;
  v_tag date := (now() at time zone 'Europe/Zurich')::date;
  v_anzahl int;
begin
  if auth.uid() is null or p_firma is distinct from public.meine_firma() then raise exception 'nicht Mitglied dieser Firma'; end if;
  select coalesce((select s.hilfen_pro_tag from public.firmenschluessel s where s.firma_id = p_firma), 40) into v_limit;
  insert into public.hilfsaufrufe as h (user_id, tag, anzahl) values (auth.uid(), v_tag, 1)
  on conflict (user_id, tag) do update set anzahl = h.anzahl + 1 where h.anzahl < v_limit
  returning h.anzahl into v_anzahl;
  delete from public.hilfsaufrufe h where h.user_id = auth.uid() and h.tag < v_tag - 7;
  return query select v_anzahl is not null, v_limit;
end $$;

-- Eigener Stand: dazu Hilfsaufrufe heute und das Tageslimit.
drop function public.mein_stand();
create function public.mein_stand()
returns table(posts int, limit_pro_person int, endung text, hilfen_heute int, hilfen_pro_tag int)
language sql stable security definer set search_path = public as $$
  select
    coalesce((select v.posts from public.verbrauch v where v.user_id = auth.uid()
      and v.monat = date_trunc('month', now() at time zone 'Europe/Zurich')::date), 0),
    coalesce(s.limit_pro_person, 30),
    s.endung,
    coalesce((select h.anzahl from public.hilfsaufrufe h where h.user_id = auth.uid()
      and h.tag = (now() at time zone 'Europe/Zurich')::date), 0),
    coalesce(s.hilfen_pro_tag, 40)
  from public.firmen f left join public.firmenschluessel s on s.firma_id = f.id
  where f.id = public.meine_firma()
$$;

-- Übersicht für Verwalter: dazu die geschätzten Kosten jeder Person in diesem Monat.
drop function public.mitglieder_uebersicht();
create function public.mitglieder_uebersicht()
returns table(user_id uuid, email text, rolle text, posts int, usd numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.bin_verwalter() then raise exception 'nur für Verwalter'; end if;
  return query
    select m.user_id, u.email::text, m.rolle, coalesce(v.posts, 0), coalesce(k.usd, 0)::numeric
    from public.mitglieder m
    join auth.users u on u.id = m.user_id
    left join public.verbrauch v on v.user_id = m.user_id
      and v.monat = date_trunc('month', now() at time zone 'Europe/Zurich')::date
    left join public.kosten k on k.user_id = m.user_id and k.firma_id = m.firma_id
      and k.monat = date_trunc('month', now() at time zone 'Europe/Zurich')::date
    where m.firma_id = public.meine_firma()
    order by u.email;
end $$;

-- 2. Wer aus einer Firma entfernt wird, dessen Entwürfe in dieser Firma verschwinden mit, in derselben Transaktion.
--    Gilt für jedes Entfernen: durch den Verwalter, beim Verlassen und direkt in der Datenbank.
create function public.mitglied_entfernt() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.entwuerfe where user_id = old.user_id and firma_id = old.firma_id;
  return old;
end $$;
revoke all on function public.mitglied_entfernt() from public, anon, authenticated;
create trigger mitglied_entfernt after delete on public.mitglieder for each row execute function public.mitglied_entfernt();

-- 3. Eine Variante feldweise ändern statt das ganze Array zu schreiben. So überschreiben sich zwei gleichzeitige
--    Änderungen (zum Beispiel Hook-Check und Karussell in zwei Fenstern) nicht mehr. Läuft mit den Rechten der
--    Person: Die Regeln auf entwuerfe lassen nur eigene Entwürfe der eigenen Firma zu.
create function public.variante_aendern(p_entwurf uuid, p_nr int, p_setzen jsonb, p_entfernen text[] default '{}') returns boolean
language plpgsql security invoker set search_path = public as $$
begin
  if p_nr is null or p_nr < 0 or p_nr > 2 then raise exception 'ungültige Variante'; end if;
  if jsonb_typeof(coalesce(p_setzen, '{}'::jsonb)) <> 'object' or pg_column_size(p_setzen) > 60000 then raise exception 'ungültige Änderung'; end if;
  update public.entwuerfe e
  set varianten = jsonb_set(e.varianten, array[p_nr::text], ((e.varianten -> p_nr) - coalesce(p_entfernen, '{}'::text[])) || coalesce(p_setzen, '{}'::jsonb))
  where e.id = p_entwurf and jsonb_typeof(e.varianten -> p_nr) = 'object';
  return found;
end $$;

-- 4. Themenliste: Schreiben nur mit dem Schloss des Servers. Der Server leitet es aus seinem Geheimnis ab
--    (KEY_ENCRYPTION_SECRET), die Datenbank kennt nur den Hash. So kann kein Mitglied die Liste der Woche
--    überschreiben und damit neue, bezahlte Suchen für die Kollegen auslösen.
--    Das Schloss setzt der Server beim Hinterlegen des Schlüssels. Firmen, deren Schlüssel vor dieser Migration
--    hinterlegt wurde, haben noch keines: Dort legt der erste Aufruf mit Schloss es fest. Hinterlegt der Verwalter
--    den Schlüssel neu, setzt der Server das Schloss ebenfalls neu.
drop function public.firmenschluessel_setzen(text, text);
create function public.firmenschluessel_setzen(p_chiffre text, p_endung text, p_themen_schloss text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_hash text := case when length(p_themen_schloss) >= 20 then encode(sha256(convert_to(p_themen_schloss, 'UTF8')), 'hex') end;
begin
  if not public.bin_verwalter() then raise exception 'nur für Verwalter'; end if;
  insert into public.firmenschluessel (firma_id, chiffre, endung, themen_schloss) values (public.meine_firma(), p_chiffre, right(p_endung, 4), v_hash)
  on conflict (firma_id) do update set chiffre = excluded.chiffre, endung = excluded.endung,
    themen_schloss = coalesce(excluded.themen_schloss, public.firmenschluessel.themen_schloss);
end $$;

drop function public.themen_speichern(text, date, text, jsonb, boolean, text);
create function public.themen_speichern(p_branche text, p_woche date, p_fokus text, p_themen jsonb, p_ohne_suche boolean, p_signatur text, p_schloss text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_firma uuid := public.meine_firma();
  v_hash text;
  v_gegeben text;
begin
  if v_firma is null then raise exception 'nicht Mitglied einer Firma'; end if;
  if p_woche is distinct from date_trunc('week', now() at time zone 'Europe/Zurich')::date then raise exception 'nur die laufende Woche'; end if;
  if jsonb_typeof(p_themen) <> 'array' or pg_column_size(p_themen) > 20000 then raise exception 'ungültige Themenliste'; end if;
  if p_schloss is null or length(p_schloss) < 20 then raise exception 'ohne Schloss'; end if;
  v_gegeben := encode(sha256(convert_to(p_schloss, 'UTF8')), 'hex');
  insert into public.firmenschluessel (firma_id) values (v_firma) on conflict (firma_id) do nothing;
  select s.themen_schloss into v_hash from public.firmenschluessel s where s.firma_id = v_firma for update;
  if v_hash is null then
    update public.firmenschluessel set themen_schloss = v_gegeben where firma_id = v_firma;
  elsif v_hash <> v_gegeben then
    raise exception 'falsches Schloss';
  end if;
  insert into public.themen (firma_id, branche, woche, fokus, themen, ohne_suche, signatur)
  values (v_firma, left(p_branche, 80), p_woche, left(coalesce(p_fokus, ''), 80), p_themen, p_ohne_suche, left(p_signatur, 200))
  on conflict (firma_id, branche, woche, fokus) do update set themen = excluded.themen, ohne_suche = excluded.ohne_suche, signatur = excluded.signatur;
end $$;

revoke all on function public.kosten_buchen(uuid, bigint, bigint, int, numeric), public.budget_pruefen(uuid), public.firma_kosten(),
  public.kostenrahmen_setzen(numeric, int), public.mein_stand(), public.mitglieder_uebersicht(), public.variante_aendern(uuid, int, jsonb, text[]),
  public.firmenschluessel_setzen(text, text, text), public.themen_speichern(text, date, text, jsonb, boolean, text, text) from public, anon;
grant execute on function public.kosten_buchen(uuid, bigint, bigint, int, numeric), public.budget_pruefen(uuid), public.firma_kosten(),
  public.kostenrahmen_setzen(numeric, int), public.mein_stand(), public.mitglieder_uebersicht(), public.variante_aendern(uuid, int, jsonb, text[]),
  public.firmenschluessel_setzen(text, text, text), public.themen_speichern(text, date, text, jsonb, boolean, text, text) to authenticated;
