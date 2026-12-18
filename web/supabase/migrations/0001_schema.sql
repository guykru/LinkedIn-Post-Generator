-- LinkedIn Post Generator: Firmen, Mitglieder, Profile, Entwürfe, Themen, Einladungen.
-- Jede Tabelle hat Row Level Security. Firmen sind strikt getrennt, Entwürfe und Stil gehören nur der Person.

create table public.firmen (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  erstellt timestamptz not null default now()
);

create table public.mitglieder (
  firma_id uuid not null references public.firmen (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  rolle text not null check (rolle in ('verwalter', 'mitglied')),
  primary key (firma_id, user_id),
  unique (user_id) -- eine Person gehört zu genau einer Firma
);

create table public.firmenprofile (
  firma_id uuid primary key references public.firmen (id) on delete cascade,
  was text not null default '' check (length(was) <= 4000),
  wen text not null default '' check (length(wen) <= 4000),
  tabu text not null default '' check (length(tabu) <= 4000)
);

create table public.personen (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stil text not null default '' check (length(stil) <= 4000)
);

create table public.entwuerfe (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  firma_id uuid not null references public.firmen (id) on delete cascade,
  titel text not null default '',
  ton text not null default '',
  varianten jsonb not null,
  pruefen jsonb not null default '[]',
  quelle jsonb,
  ueberarbeitungen int not null default 0,
  erstellt timestamptz not null default now()
);
create index entwuerfe_user_erstellt on public.entwuerfe (user_id, erstellt desc);

create table public.themen (
  id uuid primary key default gen_random_uuid(),
  branche text not null,
  woche date not null,
  themen jsonb not null,
  ohne_suche boolean not null default false,
  erstellt timestamptz not null default now(),
  unique (branche, woche)
);

create table public.einladungen (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references public.firmen (id) on delete cascade,
  email text not null check (length(email) between 3 and 320),
  rolle text not null default 'mitglied' check (rolle in ('verwalter', 'mitglied')),
  eingeloest timestamptz,
  erstellt timestamptz not null default now()
);
create unique index einladungen_offen on public.einladungen (firma_id, lower(email)) where eingeloest is null;

-- Hilfsfunktionen. Security definer, damit die Regeln auf mitglieder nicht sich selbst aufrufen.
create function public.meine_firma() returns uuid
language sql stable security definer set search_path = public as $$
  select firma_id from public.mitglieder where user_id = auth.uid()
$$;

create function public.bin_verwalter() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mitglieder where user_id = auth.uid() and rolle = 'verwalter')
$$;

alter table public.firmen enable row level security;
alter table public.mitglieder enable row level security;
alter table public.firmenprofile enable row level security;
alter table public.personen enable row level security;
alter table public.entwuerfe enable row level security;
alter table public.themen enable row level security;
alter table public.einladungen enable row level security;

create policy firmen_lesen on public.firmen for select to authenticated using (id = public.meine_firma());
create policy firmen_aendern on public.firmen for update to authenticated
  using (id = public.meine_firma() and public.bin_verwalter()) with check (id = public.meine_firma());

create policy mitglieder_lesen on public.mitglieder for select to authenticated using (firma_id = public.meine_firma());
-- Mitgliedschaften entstehen nur über firma_anlegen und einladung_einloesen. Verwalter dürfen entfernen.
create policy mitglieder_entfernen on public.mitglieder for delete to authenticated
  using (firma_id = public.meine_firma() and public.bin_verwalter() and user_id <> auth.uid());

create policy profil_lesen on public.firmenprofile for select to authenticated using (firma_id = public.meine_firma());
create policy profil_aendern on public.firmenprofile for update to authenticated
  using (firma_id = public.meine_firma() and public.bin_verwalter()) with check (firma_id = public.meine_firma());

create policy personen_selbst on public.personen for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy entwuerfe_selbst on public.entwuerfe for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and firma_id = public.meine_firma());

create policy themen_lesen on public.themen for select to authenticated using (true);

create policy einladungen_verwalter on public.einladungen for all to authenticated
  using (firma_id = public.meine_firma() and public.bin_verwalter())
  with check (firma_id = public.meine_firma() and public.bin_verwalter());

-- Rechte: Angemeldete arbeiten nur über die Regeln oben, Unangemeldete gar nicht.
revoke all on all tables in schema public from anon, authenticated;
grant select, update on public.firmen, public.firmenprofile to authenticated;
grant select, delete on public.mitglieder to authenticated;
grant select, insert, update, delete on public.personen, public.entwuerfe, public.einladungen to authenticated;
grant select on public.themen to authenticated;

-- Firma, leeres Profil und Verwalter-Mitgliedschaft in einem Schritt.
create function public.firma_anlegen(name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  neu uuid;
begin
  if auth.uid() is null then raise exception 'nicht angemeldet'; end if;
  if exists (select 1 from public.mitglieder where user_id = auth.uid()) then
    raise exception 'gehört bereits zu einer Firma';
  end if;
  insert into public.firmen (name) values (trim(name)) returning id into neu;
  insert into public.firmenprofile (firma_id) values (neu);
  insert into public.mitglieder (firma_id, user_id, rolle) values (neu, auth.uid(), 'verwalter');
  insert into public.personen (user_id) values (auth.uid()) on conflict do nothing;
  return neu;
end $$;

-- Verwandelt beim ersten Login eine offene Einladung zur eigenen E-Mail-Adresse in eine Mitgliedschaft.
create function public.einladung_einloesen() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  meine_email text;
  e record;
begin
  if auth.uid() is null then raise exception 'nicht angemeldet'; end if;
  if exists (select 1 from public.mitglieder where user_id = auth.uid()) then return public.meine_firma(); end if;
  select lower(email) into meine_email from auth.users where id = auth.uid();
  select * into e from public.einladungen
    where lower(email) = meine_email and eingeloest is null order by erstellt limit 1 for update;
  if not found then return null; end if;
  insert into public.mitglieder (firma_id, user_id, rolle) values (e.firma_id, auth.uid(), e.rolle);
  insert into public.personen (user_id) values (auth.uid()) on conflict do nothing;
  update public.einladungen set eingeloest = now() where id = e.id;
  return e.firma_id;
end $$;

revoke all on function public.firma_anlegen(text), public.einladung_einloesen(), public.meine_firma(), public.bin_verwalter() from public, anon;
grant execute on function public.firma_anlegen(text), public.einladung_einloesen(), public.meine_firma(), public.bin_verwalter() to authenticated;
