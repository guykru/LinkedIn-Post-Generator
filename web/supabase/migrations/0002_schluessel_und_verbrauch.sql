-- KI-Schlüssel pro Firma (verschlüsselt) und Monatslimit pro Person.

create table public.firmenschluessel (
  firma_id uuid primary key references public.firmen(id) on delete cascade,
  chiffre text,
  endung text,
  limit_pro_person int not null default 30 check (limit_pro_person between 1 and 1000)
);

create table public.verbrauch (
  user_id uuid not null references auth.users(id) on delete cascade,
  firma_id uuid not null references public.firmen(id) on delete cascade,
  monat date not null,
  posts int not null default 0 check (posts >= 0),
  primary key (user_id, monat)
);

alter table public.firmenschluessel enable row level security;
alter table public.verbrauch enable row level security;

-- Die Tabelle mit der Chiffre liest und schreibt niemand direkt.
revoke all on public.firmenschluessel, public.verbrauch from anon, authenticated;
grant select on public.verbrauch to authenticated;

create policy verbrauch_lesen on public.verbrauch for select to authenticated
  using (user_id = auth.uid() or (firma_id = public.meine_firma() and public.bin_verwalter()));

-- Was der Browser sehen darf: die letzten vier Zeichen und das Limit, nur für die eigene Firma.
create view public.firmenschluessel_info as
  select f.id as firma_id, s.endung, coalesce(s.limit_pro_person, 30) as limit_pro_person
  from public.firmen f left join public.firmenschluessel s on s.firma_id = f.id
  where f.id = public.meine_firma();
revoke all on public.firmenschluessel_info from anon, authenticated;
grant select on public.firmenschluessel_info to authenticated;

-- Die Chiffre der eigenen Firma. Ohne KEY_ENCRYPTION_SECRET des Servers ist sie wertlos.
create function public.firmenschluessel_chiffre() returns text
language sql stable security definer set search_path = public as $$
  select chiffre from public.firmenschluessel where firma_id = public.meine_firma()
$$;

create function public.firmenschluessel_setzen(p_chiffre text, p_endung text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.bin_verwalter() then raise exception 'nur für Verwalter'; end if;
  insert into public.firmenschluessel (firma_id, chiffre, endung) values (public.meine_firma(), p_chiffre, right(p_endung, 4))
  on conflict (firma_id) do update set chiffre = excluded.chiffre, endung = excluded.endung;
end $$;

create function public.firmenschluessel_entfernen() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.bin_verwalter() then raise exception 'nur für Verwalter'; end if;
  update public.firmenschluessel set chiffre = null, endung = null where firma_id = public.meine_firma();
end $$;

create function public.limit_setzen(p_limit int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.bin_verwalter() then raise exception 'nur für Verwalter'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000 then raise exception 'Limit muss zwischen 1 und 1000 liegen'; end if;
  insert into public.firmenschluessel (firma_id, limit_pro_person) values (public.meine_firma(), p_limit)
  on conflict (firma_id) do update set limit_pro_person = excluded.limit_pro_person;
end $$;

-- Prüft das Monatslimit und zählt in einem Schritt hoch. Zwei gleichzeitige Anfragen am Limit
-- kommen nicht beide durch, weil die Zeile beim Hochzählen gesperrt und die Bedingung neu geprüft wird.
create function public.verbrauch_buchen(p_firma uuid)
returns table(erlaubt boolean, posts int, limit_pro_person int)
language plpgsql security definer set search_path = public as $$
declare
  v_limit int;
  v_posts int;
  v_monat date := date_trunc('month', now() at time zone 'Europe/Zurich')::date;
begin
  if auth.uid() is null or p_firma is distinct from public.meine_firma() then raise exception 'nicht Mitglied dieser Firma'; end if;
  select coalesce((select s.limit_pro_person from public.firmenschluessel s where s.firma_id = p_firma), 30) into v_limit;
  insert into public.verbrauch as v (user_id, firma_id, monat, posts) values (auth.uid(), p_firma, v_monat, 1)
  on conflict (user_id, monat) do update set posts = v.posts + 1 where v.posts < v_limit
  returning v.posts into v_posts;
  if v_posts is not null then
    return query select true, v_posts, v_limit;
  else
    select v.posts into v_posts from public.verbrauch v where v.user_id = auth.uid() and v.monat = v_monat;
    return query select false, coalesce(v_posts, 0), v_limit;
  end if;
end $$;

-- Nimmt eine Buchung zurück, wenn der Aufruf an die KI danach gescheitert ist.
create function public.verbrauch_zuruecknehmen(p_firma uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_firma is distinct from public.meine_firma() then raise exception 'nicht Mitglied dieser Firma'; end if;
  update public.verbrauch set posts = posts - 1
  where user_id = auth.uid() and monat = date_trunc('month', now() at time zone 'Europe/Zurich')::date and posts > 0;
end $$;

-- Mitglieder der eigenen Firma mit Adresse und Verbrauch im laufenden Monat, nur für Verwalter.
create function public.mitglieder_uebersicht()
returns table(user_id uuid, email text, rolle text, posts int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.bin_verwalter() then raise exception 'nur für Verwalter'; end if;
  return query
    select m.user_id, u.email::text, m.rolle, coalesce(v.posts, 0)
    from public.mitglieder m
    join auth.users u on u.id = m.user_id
    left join public.verbrauch v on v.user_id = m.user_id
      and v.monat = date_trunc('month', now() at time zone 'Europe/Zurich')::date
    where m.firma_id = public.meine_firma()
    order by u.email;
end $$;

revoke all on function public.firmenschluessel_chiffre(), public.firmenschluessel_setzen(text, text), public.firmenschluessel_entfernen(),
  public.limit_setzen(int), public.verbrauch_buchen(uuid), public.verbrauch_zuruecknehmen(uuid), public.mitglieder_uebersicht() from public, anon;
grant execute on function public.firmenschluessel_chiffre(), public.firmenschluessel_setzen(text, text), public.firmenschluessel_entfernen(),
  public.limit_setzen(int), public.verbrauch_buchen(uuid), public.verbrauch_zuruecknehmen(uuid), public.mitglieder_uebersicht() to authenticated;

-- Eigener Stand für die Anzeige im Menü: Posts im laufenden Monat, Limit und Endung des Schlüssels.
create function public.mein_stand()
returns table(posts int, limit_pro_person int, endung text)
language sql stable security definer set search_path = public as $$
  select
    coalesce((select v.posts from public.verbrauch v where v.user_id = auth.uid()
      and v.monat = date_trunc('month', now() at time zone 'Europe/Zurich')::date), 0),
    coalesce(s.limit_pro_person, 30),
    s.endung
  from public.firmen f left join public.firmenschluessel s on s.firma_id = f.id
  where f.id = public.meine_firma()
$$;
revoke all on function public.mein_stand() from public, anon;
grant execute on function public.mein_stand() to authenticated;
